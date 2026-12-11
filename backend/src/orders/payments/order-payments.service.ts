import { InjectTransaction, Transactional } from '@nestjs-cls/transactional';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { OrderStage, OrderStatus, RefundStatus } from '@prisma/client';
import { AppConfig } from '@/config/app.config';
import { NotificationEvent } from '@/common/events/notification-events';
import { NotificationsService, PendingNotification } from '@/notifications/notifications.service';
import {
  PAYMENT_GATEWAY,
  PaymentGateway,
  PaymentWebhook,
  STRIPE_EVENT_FAILED,
  STRIPE_EVENT_SUCCEEDED,
} from '@/payments/payment-gateway.interface';
import { Tx } from '@/prisma/transaction';
import { StockReservationsService } from '@/stock/stock-reservations.service';
import { OrderEntity } from '../entities/order.entity';
import { toOrderNotice } from '../order-notice';
import { CloseReason, OrderStateService } from '../order-state.service';
import { isAwaitingPayment, isClosedStatus } from '../order-status.rules';
import { OrdersService } from '../orders.service';

const MILLISECONDS_IN_SECOND = 1000;
const EXPIRY_BATCH = 100;
const REFUND_BATCH = 50;
const DECLINED_MESSAGE = 'Payment was declined.';

interface ConfirmOutcome {
  owedOrderId: string | null;
  notifications: PendingNotification[];
}

@Injectable()
export class OrderPaymentsService {
  private readonly logger = new Logger(OrderPaymentsService.name);

  constructor(
    @Inject(PAYMENT_GATEWAY) private readonly gateway: PaymentGateway,
    @InjectTransaction() private readonly db: Tx,
    private readonly orders: OrdersService,
    private readonly state: OrderStateService,
    private readonly reservations: StockReservationsService,
    private readonly notifications: NotificationsService,
    private readonly config: AppConfig,
  ) {}

  async handleWebhook(rawBody: Buffer, signature: string): Promise<void> {
    const webhook = this.gateway.parseWebhook(rawBody, signature);
    if ((await this.db.paymentWebhookEvent.count({ where: { id: webhook.eventId } })) > 0) {
      return;
    }
    if (webhook.type === STRIPE_EVENT_SUCCEEDED) {
      await this.settle(webhook.paymentIntentId, webhook.occurredAt);
    } else if (webhook.type === STRIPE_EVENT_FAILED) {
      await this.recordFailure(webhook);
    }
    await this.db.paymentWebhookEvent.upsert({
      where: { id: webhook.eventId },
      create: { id: webhook.eventId, type: webhook.type },
      update: {},
    });
  }

  async settle(paymentIntentId: string, paidAt: Date): Promise<void> {
    const outcome = await this.confirm(paymentIntentId, paidAt);
    await this.notifications.dispatch(outcome.notifications);
    if (outcome.owedOrderId !== null) {
      await this.refund(outcome.owedOrderId);
    }
  }

  async reconcile(paymentIntentId: string): Promise<boolean> {
    const paidAt = await this.gateway.succeededAt(paymentIntentId);
    if (paidAt === null) {
      return false;
    }
    await this.settle(paymentIntentId, paidAt);
    return true;
  }

  async abandon(paymentIntentId: string | null): Promise<void> {
    if (paymentIntentId === null) {
      return;
    }
    try {
      await this.gateway.cancelIntent(paymentIntentId);
    } catch (error) {
      this.logger.warn(`Could not cancel the payment intent ${paymentIntentId}: ${this.describe(error)}`);
      try {
        await this.reconcile(paymentIntentId);
      } catch (inner) {
        this.logger.error(`Could not check the abandoned payment ${paymentIntentId}: ${this.describe(inner)}`);
      }
    }
  }

  async refund(orderId: string): Promise<boolean> {
    const order = await this.orders.findById(orderId);
    if (!order || order.refundStatus !== RefundStatus.pending || order.paymentIntentId === null) {
      return false;
    }
    try {
      await this.gateway.refund(order.paymentIntentId);
    } catch (error) {
      this.logger.error(`A refund of order ${orderId} failed and will be retried: ${this.describe(error)}`);
      return false;
    }
    const event = await this.recordRefund(orderId);
    if (!event) {
      return false;
    }
    await this.notifications.dispatch([event]);
    return true;
  }

  async retryRefunds(): Promise<number> {
    let refunded = 0;
    for (const orderId of await this.orders.pendingRefundIds(REFUND_BATCH)) {
      refunded += (await this.refund(orderId)) ? 1 : 0;
    }
    return refunded;
  }

  async expireUnpaid(): Promise<number> {
    let expired = 0;
    for (const orderId of await this.orders.overduePaymentIds(EXPIRY_BATCH)) {
      const order = await this.orders.findById(orderId);
      if (order?.paymentIntentId && (await this.alreadyPaidOrUnknown(order.paymentIntentId))) {
        continue;
      }
      const closed = await this.closeIfOverdue(orderId);
      if (closed) {
        await this.notifications.dispatch([closed.event]);
        await this.abandon(closed.order.paymentIntentId);
        expired += 1;
      }
    }
    return expired;
  }

  @Transactional()
  private async confirm(paymentIntentId: string, paidAt: Date): Promise<ConfirmOutcome> {
    const order = await this.orders.lockByPaymentIntent(paymentIntentId);
    if (!order) {
      return { owedOrderId: null, notifications: [] };
    }
    if (isClosedStatus(order.status)) {
      return { owedOrderId: await this.owedBack(order), notifications: [] };
    }
    if (order.status !== OrderStatus.payment_pending) {
      return { owedOrderId: null, notifications: [] };
    }
    if (this.isOverdue(order, paidAt)) {
      const event = await this.state.close(order, OrderStatus.payment_failed, CloseReason.PaymentExpired);
      await this.orders.markRefundPending(order.id);
      return { owedOrderId: order.id, notifications: [event] };
    }
    if (!(await this.reservations.commit(order.id))) {
      const event = await this.state.close(order, OrderStatus.cancelled, CloseReason.StockUnavailable);
      await this.orders.markRefundPending(order.id);
      return { owedOrderId: order.id, notifications: [event] };
    }
    await this.orders.transition(order.id, OrderStatus.confirmed, OrderStage.paid);
    return { owedOrderId: null, notifications: [await this.notifications.enqueue(NotificationEvent.OrderConfirmed, toOrderNotice(order))] };
  }

  @Transactional()
  private async recordRefund(orderId: string): Promise<PendingNotification | null> {
    const current = await this.orders.lockById(orderId);
    if (!current || current.refundStatus !== RefundStatus.pending) {
      return null;
    }
    await this.orders.markRefunded(orderId);
    return this.notifications.enqueue(NotificationEvent.OrderRefunded, toOrderNotice(current));
  }

  @Transactional()
  private async closeIfOverdue(orderId: string): Promise<{ order: OrderEntity; event: PendingNotification } | null> {
    const order = await this.orders.lockById(orderId);
    if (!order || !isAwaitingPayment(order.status) || !this.isOverdue(order, new Date())) {
      return null;
    }
    return { order, event: await this.state.close(order, OrderStatus.payment_failed, CloseReason.PaymentExpired) };
  }

  @Transactional()
  private async recordFailure(webhook: PaymentWebhook): Promise<void> {
    const order = await this.orders.lockByPaymentIntent(webhook.paymentIntentId);
    if (order && order.status === OrderStatus.payment_pending) {
      await this.orders.setFailureReason(order.id, webhook.failureMessage ?? DECLINED_MESSAGE);
    }
  }

  private async owedBack(order: OrderEntity): Promise<string | null> {
    if (order.refundStatus === RefundStatus.refunded) {
      return null;
    }
    if (order.refundStatus === null) {
      await this.orders.markRefundPending(order.id);
    }
    return order.id;
  }

  private async alreadyPaidOrUnknown(paymentIntentId: string): Promise<boolean> {
    try {
      return await this.reconcile(paymentIntentId);
    } catch (error) {
      this.logger.warn(`The payment provider did not answer; the order is checked again later: ${this.describe(error)}`);
      return true;
    }
  }

  private isOverdue(order: OrderEntity, at: Date): boolean {
    if (order.paymentExpiresAt === null) {
      return false;
    }
    return at.getTime() > order.paymentExpiresAt.getTime() + this.config.paymentMarginSeconds * MILLISECONDS_IN_SECOND;
  }

  private describe(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
  }
}
