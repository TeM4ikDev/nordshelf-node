import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { StockReservationsService } from '@/stock/stock-reservations.service';
import { DeliveryService } from './delivery/delivery.service';
import { OrderPaymentsService } from './payments/order-payments.service';

@Injectable()
export class OrdersTasks {
  private readonly logger = new Logger(OrdersTasks.name);

  constructor(
    private readonly payments: OrderPaymentsService,
    private readonly reservations: StockReservationsService,
    private readonly delivery: DeliveryService,
  ) {}

  @Cron(CronExpression.EVERY_MINUTE)
  async run(): Promise<void> {
    await this.guarded('expire unpaid orders', async () => this.payments.expireUnpaid());
    await this.guarded('expire reservations', async () => this.reservations.expireDue());
    await this.guarded('retry refunds', async () => this.payments.retryRefunds());
    await this.guarded('advance demo delivery', async () => this.delivery.advanceDemoOrders());
  }

  private async guarded(name: string, work: () => Promise<number>): Promise<void> {
    try {
      const count = await work();
      if (count > 0) {
        this.logger.log(`${name}: ${count}`);
      }
    } catch (error) {
      this.logger.error(`${name} failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
}
