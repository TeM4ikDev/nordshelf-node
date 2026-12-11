import { Module } from '@nestjs/common';
import { AppConfig } from '@/config/app.config';
import { DisabledPaymentGateway } from './disabled-payment.gateway';
import { PAYMENT_GATEWAY, PaymentGateway } from './payment-gateway.interface';
import { StripePaymentGateway } from './stripe-payment.gateway';

@Module({
  providers: [
    {
      provide: PAYMENT_GATEWAY,
      inject: [AppConfig],
      useFactory: (config: AppConfig): PaymentGateway => {
        if (!config.stripeSecretKey) {
          return new DisabledPaymentGateway();
        }
        if (!config.stripeWebhookSecret) {
          throw new Error('STRIPE_WEBHOOK_SECRET is required when STRIPE_SECRET_KEY is set');
        }
        return new StripePaymentGateway(config.stripeSecretKey, config.stripeWebhookSecret);
      },
    },
  ],
  exports: [PAYMENT_GATEWAY],
})
export class PaymentsModule {}
