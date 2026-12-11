import { PaymentsUnavailableException } from './payments.exceptions';
import { PaymentGateway, PaymentIntent, PaymentWebhook } from './payment-gateway.interface';

export class DisabledPaymentGateway implements PaymentGateway {
  async createIntent(): Promise<PaymentIntent> {
    throw new PaymentsUnavailableException();
  }

  async cancelIntent(): Promise<void> {
    throw new PaymentsUnavailableException();
  }

  async refund(): Promise<void> {
    throw new PaymentsUnavailableException();
  }

  async succeededAt(): Promise<Date | null> {
    throw new PaymentsUnavailableException();
  }

  parseWebhook(): PaymentWebhook {
    throw new PaymentsUnavailableException();
  }
}
