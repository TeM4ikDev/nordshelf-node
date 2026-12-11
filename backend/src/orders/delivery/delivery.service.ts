import { Transactional } from '@nestjs-cls/transactional';
import { ConflictException, Injectable } from '@nestjs/common';
import { OrderStage, UserRole } from '@prisma/client';
import { randomInt } from 'node:crypto';
import { AppConfig } from '@/config/app.config';
import { NotificationEvent } from '@/common/events/notification-events';
import { NotificationsService, PendingNotification } from '@/notifications/notifications.service';
import { AuthUser } from '@/common/interfaces/auth-user.interface';
import { OrderEntity } from '../entities/order.entity';
import {
  DeliveryNotAvailableException,
  OrderActionForbiddenException,
  OrderNotFoundException,
  UnexpectedDeliveryStageException,
} from '../exceptions/order.exceptions';
import { toOrderNotice } from '../order-notice';
import { isDeliverable, nextDeliveryStage, statusAfterStage } from '../order-status.rules';
import { OrdersService } from '../orders.service';

export interface AdvanceInput {
  expectedStage: OrderStage | null;
  note: string | null;
  trackingNumber: string | null;
}

const TRACKING_PREFIX = 'NS-';
const TRACKING_DIGITS = 12;
const DEMO_BATCH = 50;
const MILLISECONDS_IN_SECOND = 1000;

@Injectable()
export class DeliveryService {
  constructor(
    private readonly orders: OrdersService,
    private readonly notifications: NotificationsService,
    private readonly config: AppConfig,
  ) {}

  async advanceAsAdmin(actor: AuthUser, orderId: string, input: AdvanceInput): Promise<OrderEntity> {
    if (actor.role !== UserRole.ADMIN) {
      throw new OrderActionForbiddenException();
    }
    return this.advance(orderId, input);
  }

  async advance(orderId: string, input: AdvanceInput): Promise<OrderEntity> {
    const { order, notifications } = await this.step(orderId, input);
    await this.notifications.dispatch(notifications);
    return order;
  }

  async advanceDemoOrders(): Promise<number> {
    if (!this.config.demoDelivery) {
      return 0;
    }
    const idleSince = new Date(Date.now() - this.config.demoStageSeconds * MILLISECONDS_IN_SECOND);
    let advanced = 0;
    for (const orderId of await this.orders.dueDeliveryIds(idleSince, DEMO_BATCH)) {
      try {
        await this.advance(orderId, { expectedStage: null, note: null, trackingNumber: null });
        advanced += 1;
      } catch (error) {
        if (!(error instanceof ConflictException)) {
          throw error;
        }
      }
    }
    return advanced;
  }

  @Transactional()
  private async step(orderId: string, input: AdvanceInput): Promise<{ order: OrderEntity; notifications: PendingNotification[] }> {
    const order = await this.orders.lockById(orderId);
    if (!order) {
      throw new OrderNotFoundException();
    }
    const next = isDeliverable(order.status) ? nextDeliveryStage(order.stage) : null;
    if (next === null) {
      throw new DeliveryNotAvailableException();
    }
    if (input.expectedStage !== null && input.expectedStage !== next) {
      throw new UnexpectedDeliveryStageException(next);
    }

    await this.orders.advanceStage(order.id, next, statusAfterStage(next), input.note);
    if (next === OrderStage.shipped) {
      await this.orders.setTrackingNumber(order.id, input.trackingNumber ?? order.trackingNumber ?? this.generateTrackingNumber());
    }

    const updated = await this.orders.getById(order.id);
    const notifications: PendingNotification[] = [];
    if (next === OrderStage.shipped) {
      notifications.push(await this.notifications.enqueue(NotificationEvent.OrderShipped, toOrderNotice(updated)));
    }
    if (next === OrderStage.delivered) {
      notifications.push(await this.notifications.enqueue(NotificationEvent.OrderCompleted, toOrderNotice(updated)));
    }
    return { order: updated, notifications };
  }

  private generateTrackingNumber(): string {
    let digits = '';
    for (let index = 0; index < TRACKING_DIGITS; index += 1) {
      digits += String(randomInt(10));
    }
    return `${TRACKING_PREFIX}${digits}`;
  }
}
