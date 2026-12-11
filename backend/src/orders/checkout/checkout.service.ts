import { Transactional } from '@nestjs-cls/transactional';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { OrderStatus, UserRole } from '@prisma/client';
import { AppConfig } from '@/config/app.config';
import { AuthUser } from '@/common/interfaces/auth-user.interface';
import { PAYMENT_GATEWAY, PaymentGateway, PaymentIntent } from '@/payments/payment-gateway.interface';
import { NotificationsService, PendingNotification } from '@/notifications/notifications.service';
import { PaymentsUnavailableException } from '@/payments/payments.exceptions';
import { ProductsService } from '@/products/products.service';
import { StockReservationsService } from '@/stock/stock-reservations.service';
import { OrderEntity } from '../entities/order.entity';
import {
  IdempotencyKeyReusedException,
  MixedCurrenciesException,
  OrderActionForbiddenException,
  OrderNotFoundException,
  ProductUnavailableException,
} from '../exceptions/order.exceptions';
import { OrderPaymentsService } from '../payments/order-payments.service';
import { CloseReason, OrderStateService } from '../order-state.service';
import { OrdersService } from '../orders.service';

export interface OrderLineInput {
  productId: number;
  quantity: number;
}

export interface CreateOrderInput {
  idempotencyKey: string;
  items: OrderLineInput[];
}

interface PricedLine extends OrderLineInput {
  name: string;
  priceMinor: number;
  currency: string;
}

const MILLISECONDS_IN_MINUTE = 60_000;
const MILLISECONDS_IN_SECOND = 1000;
const RESERVATION_BUFFER_SECONDS = 60;

@Injectable()
export class CheckoutService {
  private readonly logger = new Logger(CheckoutService.name);

  constructor(
    @Inject(PAYMENT_GATEWAY) private readonly gateway: PaymentGateway,
    private readonly orders: OrdersService,
    private readonly products: ProductsService,
    private readonly reservations: StockReservationsService,
    private readonly state: OrderStateService,
    private readonly payments: OrderPaymentsService,
    private readonly notifications: NotificationsService,
    private readonly config: AppConfig,
  ) {}

  async create(actor: AuthUser, input: CreateOrderInput): Promise<OrderEntity> {
    if (actor.role !== UserRole.USER) {
      throw new OrderActionForbiddenException();
    }

    const existing = await this.orders.findByIdempotencyKey(actor.id, input.idempotencyKey);
    if (existing) {
      return existing;
    }

    const lines = await this.priceLines(input.items);
    let order: OrderEntity;
    try {
      order = await this.place(actor, input.idempotencyKey, lines);
    } catch (error) {
      if (error instanceof IdempotencyKeyReusedException) {
        const raced = await this.orders.findByIdempotencyKey(actor.id, input.idempotencyKey);
        if (raced) {
          return raced;
        }
      }
      throw error;
    }

    return this.startPayment(order);
  }

  @Transactional()
  private async place(actor: AuthUser, idempotencyKey: string, lines: PricedLine[]): Promise<OrderEntity> {
    const created = await this.orders.create({
      userId: actor.id,
      userEmail: actor.email,
      currency: lines[0].currency,
      totalMinor: lines.reduce((sum, line) => sum + line.priceMinor * line.quantity, 0),
      idempotencyKey,
      items: lines.map((line) => ({ productId: line.productId, name: line.name, priceMinor: line.priceMinor, quantity: line.quantity })),
    });
    await this.reservations.reserve(
      created.id,
      lines.map((line) => ({ productId: line.productId, quantity: line.quantity })),
      new Date(Date.now() + this.reservationMilliseconds()),
    );
    return created;
  }

  private async startPayment(order: OrderEntity): Promise<OrderEntity> {
    let intent: PaymentIntent;
    try {
      intent = await this.gateway.createIntent({ orderId: order.id, amountMinor: order.totalMinor, currency: order.currency });
    } catch (error) {
      const event = await this.cancelUnpayable(order.id);
      if (event) {
        await this.notifications.dispatch([event]);
      }
      if (error instanceof PaymentsUnavailableException) {
        throw error;
      }
      this.logger.error(`Could not create a payment for order ${order.id}: ${error instanceof Error ? error.message : String(error)}`);
      throw new PaymentsUnavailableException();
    }

    if (await this.attachPayment(order.id, intent)) {
      await this.payments.abandon(intent.id);
    }
    return this.orders.getById(order.id);
  }

  @Transactional()
  private async attachPayment(orderId: string, intent: PaymentIntent): Promise<boolean> {
    const current = await this.orders.lockById(orderId);
    if (!current || current.status !== OrderStatus.payment_pending) {
      return true;
    }
    await this.orders.startPayment(orderId, {
      paymentIntentId: intent.id,
      clientSecret: intent.clientSecret,
      paymentExpiresAt: new Date(Date.now() + this.config.paymentWindowMinutes * MILLISECONDS_IN_MINUTE),
    });
    return false;
  }

  @Transactional()
  private async cancelUnpayable(orderId: string): Promise<PendingNotification | null> {
    const current = await this.orders.lockById(orderId);
    if (!current) {
      throw new OrderNotFoundException();
    }
    if (current.status !== OrderStatus.payment_pending) {
      return null;
    }
    return this.state.close(current, OrderStatus.cancelled, CloseReason.PaymentUnavailable);
  }

  private async priceLines(items: OrderLineInput[]): Promise<PricedLine[]> {
    const lines: PricedLine[] = [];
    for (const item of items) {
      const product = await this.products.findById(item.productId);
      if (!product || product.status !== 'active') {
        throw new ProductUnavailableException(item.productId);
      }
      lines.push({
        productId: item.productId,
        quantity: item.quantity,
        name: product.name,
        priceMinor: product.priceMinor,
        currency: product.currency,
      });
    }
    if (lines.some((line) => line.currency !== lines[0].currency)) {
      throw new MixedCurrenciesException();
    }
    return lines;
  }

  private reservationMilliseconds(): number {
    return (
      this.config.paymentWindowMinutes * MILLISECONDS_IN_MINUTE +
      (this.config.paymentMarginSeconds + RESERVATION_BUFFER_SECONDS) * MILLISECONDS_IN_SECOND
    );
  }
}
