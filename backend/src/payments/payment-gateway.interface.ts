export const PAYMENT_GATEWAY = Symbol('PAYMENT_GATEWAY');

export const STRIPE_EVENT_SUCCEEDED = 'payment_intent.succeeded';
export const STRIPE_EVENT_FAILED = 'payment_intent.payment_failed';

export interface PaymentIntentRequest {
  orderId: string;
  amountMinor: number;
  currency: string;
}

export interface PaymentIntent {
  id: string;
  clientSecret: string;
}

export interface PaymentWebhook {
  eventId: string;
  type: string;
  paymentIntentId: string;
  occurredAt: Date;
  failureMessage: string | null;
}

export interface PaymentGateway {
  createIntent(request: PaymentIntentRequest): Promise<PaymentIntent>;
  cancelIntent(paymentIntentId: string): Promise<void>;
  refund(paymentIntentId: string): Promise<void>;
  succeededAt(paymentIntentId: string): Promise<Date | null>;
  parseWebhook(rawBody: Buffer, signature: string): PaymentWebhook;
}
