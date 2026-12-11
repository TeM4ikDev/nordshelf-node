import { Module } from '@nestjs/common';
import { NotificationsModule } from '@/notifications/notifications.module';
import { PaymentsModule } from '@/payments/payments.module';
import { ProductsModule } from '@/products/products.module';
import { StockModule } from '@/stock/stock.module';
import { CheckoutService } from './checkout/checkout.service';
import { DeliveryService } from './delivery/delivery.service';
import { OrderCancellationService } from './order-cancellation.service';
import { OrderPaymentsService } from './payments/order-payments.service';
import { OrderStateService } from './order-state.service';
import { OrdersController } from './orders.controller';
import { OrdersService } from './orders.service';
import { OrdersTasks } from './orders.tasks';
import { StripeWebhookController } from './payments/stripe-webhook.controller';

@Module({
  imports: [NotificationsModule, PaymentsModule, ProductsModule, StockModule],
  controllers: [OrdersController, StripeWebhookController],
  providers: [
    OrdersService,
    OrderStateService,
    OrderPaymentsService,
    CheckoutService,
    OrderCancellationService,
    DeliveryService,
    OrdersTasks,
  ],
  exports: [OrdersService],
})
export class OrdersModule {}
