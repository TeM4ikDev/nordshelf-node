import { OrderNotice } from '@/common/events/notification-events';
import { OrderEntity } from './entities/order.entity';

export const toOrderNotice = (order: OrderEntity, reason: string | null = null): OrderNotice => ({
  orderId: order.id,
  email: order.userEmail,
  totalMinor: order.totalMinor,
  currency: order.currency,
  reason,
  trackingNumber: order.trackingNumber,
});
