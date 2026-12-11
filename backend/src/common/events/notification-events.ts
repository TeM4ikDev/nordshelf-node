export const NotificationEvent = {
  UserRegistered: 'user.registered',
  OrderConfirmed: 'order.confirmed',
  OrderShipped: 'order.shipped',
  OrderCompleted: 'order.completed',
  OrderCancelled: 'order.cancelled',
  OrderPaymentFailed: 'order.payment_failed',
  OrderRefunded: 'order.refunded',
} as const;

export type NotificationEventName = (typeof NotificationEvent)[keyof typeof NotificationEvent];

export interface UserNotice {
  userId: string;
  email: string;
  name: string;
}

export interface OrderNotice {
  orderId: string;
  email: string;
  totalMinor: number;
  currency: string;
  reason: string | null;
  trackingNumber: string | null;
}
