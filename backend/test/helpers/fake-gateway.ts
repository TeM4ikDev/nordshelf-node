import { PaymentGateway, PaymentIntent, PaymentIntentRequest, PaymentWebhook } from '@/payments/payment-gateway.interface';
import { UnauthorizedException } from '@nestjs/common';
import { PaymentsUnavailableException } from '@/payments/payments.exceptions';

export const VALID_SIGNATURE = 'valid';

export class FakePaymentGateway implements PaymentGateway {
  readonly intents = new Map<string, PaymentIntentRequest>();
  readonly cancelled: string[] = [];
  readonly refunded: string[] = [];
  readonly paidAt = new Map<string, Date>();
  unavailable = false;
  failRefunds = false;
  private counter = 0;

  async createIntent(request: PaymentIntentRequest): Promise<PaymentIntent> {
    if (this.unavailable) {
      throw new PaymentsUnavailableException();
    }
    this.counter += 1;
    const id = `pi_test_${Date.now()}_${this.counter}`;
    this.intents.set(id, request);
    return { id, clientSecret: `${id}_secret` };
  }

  async cancelIntent(paymentIntentId: string): Promise<void> {
    this.cancelled.push(paymentIntentId);
  }

  async refund(paymentIntentId: string): Promise<void> {
    if (this.failRefunds) {
      throw new Error('refund failed');
    }
    this.refunded.push(paymentIntentId);
  }

  async succeededAt(paymentIntentId: string): Promise<Date | null> {
    return this.paidAt.get(paymentIntentId) ?? null;
  }

  parseWebhook(rawBody: Buffer, signature: string): PaymentWebhook {
    if (signature !== VALID_SIGNATURE) {
      throw new UnauthorizedException('Invalid webhook signature.');
    }
    const parsed = JSON.parse(rawBody.toString('utf-8')) as Omit<PaymentWebhook, 'occurredAt'> & { occurredAt: string };
    return { ...parsed, occurredAt: new Date(parsed.occurredAt) };
  }
}
