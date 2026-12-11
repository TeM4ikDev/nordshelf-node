import { Transactional } from '@nestjs-cls/transactional';
import { Injectable } from '@nestjs/common';
import { OrderStatus, UserRole } from '@prisma/client';
import { AuthUser } from '@/common/interfaces/auth-user.interface';
import { NotificationsService, PendingNotification } from '@/notifications/notifications.service';
import { OrderEntity } from './entities/order.entity';
import { OrderActionForbiddenException, OrderNotFoundException } from './exceptions/order.exceptions';
import { canViewOrder } from './order-access';
import { OrderPaymentsService } from './payments/order-payments.service';
import { CloseReason, OrderStateService } from './order-state.service';
import { isPaidStatus } from './order-status.rules';
import { OrdersService } from './orders.service';

@Injectable()
export class OrderCancellationService {
  constructor(
    private readonly orders: OrdersService,
    private readonly state: OrderStateService,
    private readonly payments: OrderPaymentsService,
    private readonly notifications: NotificationsService,
  ) {}

  async cancel(actor: AuthUser, id: string): Promise<OrderEntity> {
    const { order, event } = await this.close(actor, id);
    await this.notifications.dispatch([event]);

    if (isPaidStatus(order.status)) {
      await this.payments.refund(order.id);
    } else {
      await this.payments.abandon(order.paymentIntentId);
    }
    return this.orders.getVisible(actor, id);
  }

  @Transactional()
  private async close(actor: AuthUser, id: string): Promise<{ order: OrderEntity; event: PendingNotification }> {
    const order = await this.orders.lockById(id);
    if (!order || !canViewOrder(actor, order)) {
      throw new OrderNotFoundException();
    }
    if (order.userId !== actor.id && actor.role !== UserRole.ADMIN) {
      throw new OrderActionForbiddenException();
    }
    return { order, event: await this.state.close(order, OrderStatus.cancelled, CloseReason.CancelledByUser) };
  }
}
