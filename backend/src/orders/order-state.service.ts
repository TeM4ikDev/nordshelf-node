import { Transactional } from '@nestjs-cls/transactional';
import { Injectable } from '@nestjs/common';
import { OrderStage, OrderStatus } from '@prisma/client';
import { NotificationEvent } from '@/common/events/notification-events';
import { NotificationsService, PendingNotification } from '@/notifications/notifications.service';
import { StockReservationsService } from '@/stock/stock-reservations.service';
import { OrderEntity } from './entities/order.entity';
import { InvalidStatusTransitionException } from './exceptions/order.exceptions';
import { toOrderNotice } from './order-notice';
import { canTransition, isPaidStatus } from './order-status.rules';
import { OrdersService } from './orders.service';

export type ClosedStatus = typeof OrderStatus.cancelled | typeof OrderStatus.payment_failed;

export enum CloseReason {
  CancelledByUser = 'The order was cancelled.',
  PaymentExpired = 'The payment window has expired.',
  PaymentUnavailable = 'The payment provider is not available.',
  StockUnavailable = 'The goods are no longer available.',
}

@Injectable()
export class OrderStateService {
  constructor(
    private readonly orders: OrdersService,
    private readonly reservations: StockReservationsService,
    private readonly notifications: NotificationsService,
  ) {}

  @Transactional()
  async close(order: OrderEntity, target: ClosedStatus, reason: CloseReason): Promise<PendingNotification> {
    if (!canTransition(order.status, target)) {
      throw new InvalidStatusTransitionException(order.status, target);
    }
    const stage = target === OrderStatus.payment_failed ? OrderStage.payment_failed : OrderStage.cancelled;
    await this.orders.transition(order.id, target, stage, order.failureReason ?? reason);

    if (isPaidStatus(order.status)) {
      await this.orders.markRefundPending(order.id);
      await this.reservations.returnToStock(order.id);
    } else {
      await this.reservations.release(order.id);
    }

    const name = target === OrderStatus.payment_failed ? NotificationEvent.OrderPaymentFailed : NotificationEvent.OrderCancelled;
    return this.notifications.enqueue(name, toOrderNotice(order, order.failureReason ?? reason));
  }
}
