import Stripe from 'stripe';
import { UnauthorizedException } from '@nestjs/common';
import { PaymentGateway, PaymentIntent, PaymentIntentRequest, PaymentWebhook } from './payment-gateway.interface';

const MILLISECONDS_IN_SECOND = 1000;

export class StripePaymentGateway implements PaymentGateway {
  private readonly stripe: Stripe;

  constructor(
    secretKey: string,
    private readonly webhookSecret: string,
  ) {
    this.stripe = new Stripe(secretKey);
  }

  async createIntent(request: PaymentIntentRequest): Promise<PaymentIntent> {
    const intent = await this.stripe.paymentIntents.create(
      {
        amount: request.amountMinor,
        currency: request.currency.toLowerCase(),
        automatic_payment_methods: { enabled: true },
        metadata: { orderId: request.orderId },
      },
      { idempotencyKey: `order-${request.orderId}` },
    );
    return { id: intent.id, clientSecret: intent.client_secret ?? '' };
  }

  async cancelIntent(paymentIntentId: string): Promise<void> {
    await this.stripe.paymentIntents.cancel(paymentIntentId);
  }

  async refund(paymentIntentId: string): Promise<void> {
    await this.stripe.refunds.create({ payment_intent: paymentIntentId }, { idempotencyKey: `refund-${paymentIntentId}` });
  }

  async succeededAt(paymentIntentId: string): Promise<Date | null> {
    const intent = await this.stripe.paymentIntents.retrieve(paymentIntentId, { expand: ['latest_charge'] });
    if (intent.status !== 'succeeded') {
      return null;
    }
    const charge = intent.latest_charge;
    const created = typeof charge === 'object' && charge !== null ? charge.created : intent.created;
    return new Date(created * MILLISECONDS_IN_SECOND);
  }

  parseWebhook(rawBody: Buffer, signature: string): PaymentWebhook {
    let event: Stripe.Event;
    try {
      event = this.stripe.webhooks.constructEvent(rawBody, signature, this.webhookSecret);
    } catch {
      throw new UnauthorizedException('Invalid webhook signature.');
    }
    const intent = event.data.object as Partial<Stripe.PaymentIntent>;
    return {
      eventId: event.id,
      type: event.type,
      paymentIntentId: intent.id ?? '',
      occurredAt: new Date(event.created * MILLISECONDS_IN_SECOND),
      failureMessage: intent.last_payment_error?.message ?? null,
    };
  }
}
