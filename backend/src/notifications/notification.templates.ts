import { NotificationEvent, NotificationEventName, OrderNotice, UserNotice } from '@/common/events/notification-events';

export interface RenderedMail {
  subject: string;
  text: string;
}

const MINOR_UNITS = 100;

const money = (notice: OrderNotice): string => `${(notice.totalMinor / MINOR_UNITS).toFixed(2)} ${notice.currency}`;

const orderText = (notice: OrderNotice, lines: string[]): string =>
  ['Hello,', '', ...lines, '', `Order: ${notice.orderId}`, `Total: ${money(notice)}`, '', 'Nordshelf'].join('\n');

export const renderMail = (event: NotificationEventName, payload: Record<string, unknown>): RenderedMail => {
  const order = payload as unknown as OrderNotice;
  const user = payload as unknown as UserNotice;

  switch (event) {
    case NotificationEvent.UserRegistered:
      return {
        subject: 'Welcome to Nordshelf',
        text: `Hi ${user.name},\n\nYour account is ready. Confirm your email with the link we sent earlier to start shopping.\n\nNordshelf`,
      };
    case NotificationEvent.OrderConfirmed:
      return {
        subject: 'Your order is confirmed',
        text: orderText(order, ['Thank you! We received your payment and are preparing your order.']),
      };
    case NotificationEvent.OrderShipped:
      return {
        subject: 'Your order has shipped',
        text: orderText(order, ['Your order is on its way.', order.trackingNumber ? `Tracking number: ${order.trackingNumber}` : '']),
      };
    case NotificationEvent.OrderCompleted:
      return { subject: 'Your order was delivered', text: orderText(order, ['Your order has been delivered. We hope you enjoy it.']) };
    case NotificationEvent.OrderCancelled:
      return { subject: 'Your order was cancelled', text: orderText(order, ['Your order was cancelled.', order.reason ?? '']) };
    case NotificationEvent.OrderPaymentFailed:
      return {
        subject: 'Your payment did not go through',
        text: orderText(order, ['We could not complete your payment, so the order was closed.', order.reason ?? '']),
      };
    case NotificationEvent.OrderRefunded:
      return {
        subject: 'Your refund has been issued',
        text: orderText(order, ['We have refunded your payment. It may take a few days to appear on your statement.']),
      };
  }
};
