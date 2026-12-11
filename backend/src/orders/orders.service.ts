import { InjectTransaction } from '@nestjs-cls/transactional';
import { Injectable } from '@nestjs/common';
import { OrderStage, OrderStatus, Prisma, RefundStatus } from '@prisma/client';
import { AuthUser } from '@/common/interfaces/auth-user.interface';
import { Tx } from '@/prisma/transaction';
import { canViewAllOrders, canViewOrder } from './order-access';
import { ORDER_INCLUDE, OrderEntity } from './entities/order.entity';
import { IdempotencyKeyReusedException, OrderNotFoundException } from './exceptions/order.exceptions';

const UNIQUE_VIOLATION = 'P2002';

export interface NewOrder {
  userId: string;
  userEmail: string;
  currency: string;
  totalMinor: number;
  idempotencyKey: string;
  items: { productId: number; name: string; priceMinor: number; quantity: number }[];
}

export interface OrderListQuery {
  status: OrderStatus | null;
  page: number;
  perPage: number;
}

export interface PaymentStart {
  paymentIntentId: string;
  clientSecret: string;
  paymentExpiresAt: Date;
}

@Injectable()
export class OrdersService {
  constructor(@InjectTransaction() private readonly db: Tx) {}

  async findById(id: string): Promise<OrderEntity | null> {
    return this.db.order.findUnique({ where: { id }, include: ORDER_INCLUDE });
  }

  async getById(id: string): Promise<OrderEntity> {
    const order = await this.findById(id);
    if (!order) {
      throw new OrderNotFoundException();
    }
    return order;
  }

  async getVisible(actor: AuthUser, id: string): Promise<OrderEntity> {
    const order = await this.findById(id);
    if (!order || !canViewOrder(actor, order)) {
      throw new OrderNotFoundException();
    }
    return order;
  }

  async findByIdempotencyKey(userId: string, idempotencyKey: string): Promise<OrderEntity | null> {
    return this.db.order.findUnique({ where: { userId_idempotencyKey: { userId, idempotencyKey } }, include: ORDER_INCLUDE });
  }

  async lockById(id: string): Promise<OrderEntity | null> {
    await this.db.$queryRaw`SELECT "id" FROM "Order" WHERE "id" = ${id} FOR UPDATE`;
    return this.findById(id);
  }

  async lockByPaymentIntent(paymentIntentId: string): Promise<OrderEntity | null> {
    const rows = await this.db.$queryRaw<
      { id: string }[]
    >`SELECT "id" FROM "Order" WHERE "paymentIntentId" = ${paymentIntentId} FOR UPDATE`;
    return rows.length === 0 ? null : this.findById(rows[0].id);
  }

  async create(data: NewOrder): Promise<OrderEntity> {
    try {
      return await this.db.order.create({
        data: {
          userId: data.userId,
          userEmail: data.userEmail,
          currency: data.currency,
          totalMinor: data.totalMinor,
          idempotencyKey: data.idempotencyKey,
          items: { create: data.items },
          history: { create: { status: OrderStatus.payment_pending, stage: OrderStage.placed } },
        },
        include: ORDER_INCLUDE,
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === UNIQUE_VIOLATION) {
        throw new IdempotencyKeyReusedException();
      }
      throw error;
    }
  }

  async list(actor: AuthUser, query: OrderListQuery): Promise<{ items: OrderEntity[]; total: number }> {
    const where: Prisma.OrderWhereInput = {
      ...(canViewAllOrders(actor) ? {} : { userId: actor.id }),
      ...(query.status ? { status: query.status } : {}),
    };
    const [items, total] = await Promise.all([
      this.db.order.findMany({
        where,
        include: ORDER_INCLUDE,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (query.page - 1) * query.perPage,
        take: query.perPage,
      }),
      this.db.order.count({ where }),
    ]);
    return { items, total };
  }

  async startPayment(id: string, payment: PaymentStart): Promise<void> {
    await this.db.order.update({
      where: { id },
      data: { paymentIntentId: payment.paymentIntentId, clientSecret: payment.clientSecret, paymentExpiresAt: payment.paymentExpiresAt },
    });
  }

  async transition(id: string, status: OrderStatus, stage: OrderStage, failureReason?: string): Promise<void> {
    await this.db.order.update({
      where: { id },
      data: { status, stage, ...(failureReason === undefined ? {} : { failureReason }), history: { create: { status, stage } } },
    });
  }

  async advanceStage(id: string, stage: OrderStage, status: OrderStatus | null, note: string | null): Promise<void> {
    const current = await this.db.order.findUniqueOrThrow({ where: { id }, select: { status: true } });
    await this.db.order.update({
      where: { id },
      data: { stage, ...(status ? { status } : {}), history: { create: { status: status ?? current.status, stage, note } } },
    });
  }

  async setTrackingNumber(id: string, trackingNumber: string): Promise<void> {
    await this.db.order.update({ where: { id }, data: { trackingNumber } });
  }

  async setFailureReason(id: string, failureReason: string): Promise<void> {
    await this.db.order.update({ where: { id }, data: { failureReason } });
  }

  async markRefundPending(id: string): Promise<void> {
    await this.db.order.update({ where: { id }, data: { refundStatus: RefundStatus.pending } });
  }

  async markRefunded(id: string): Promise<void> {
    await this.db.order.update({ where: { id }, data: { refundStatus: RefundStatus.refunded, refundedAt: new Date() } });
  }

  async overduePaymentIds(limit: number): Promise<string[]> {
    const rows = await this.db.order.findMany({
      where: { status: OrderStatus.payment_pending, paymentExpiresAt: { lt: new Date() } },
      select: { id: true },
      orderBy: { createdAt: 'asc' },
      take: limit,
    });
    return rows.map((row) => row.id);
  }

  async pendingRefundIds(limit: number): Promise<string[]> {
    const rows = await this.db.order.findMany({
      where: { refundStatus: RefundStatus.pending, paymentIntentId: { not: null } },
      select: { id: true },
      orderBy: { updatedAt: 'asc' },
      take: limit,
    });
    return rows.map((row) => row.id);
  }

  async dueDeliveryIds(idleSince: Date, limit: number): Promise<string[]> {
    const rows = await this.db.order.findMany({
      where: {
        status: { in: [OrderStatus.confirmed, OrderStatus.shipped] },
        stage: { in: [OrderStage.paid, OrderStage.packing, OrderStage.shipped, OrderStage.in_transit, OrderStage.out_for_delivery] },
        history: { none: { createdAt: { gt: idleSince } } },
      },
      select: { id: true },
      orderBy: { updatedAt: 'asc' },
      take: limit,
    });
    return rows.map((row) => row.id);
  }
}
