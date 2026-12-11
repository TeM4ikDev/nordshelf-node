import { Module } from '@nestjs/common';
import { ProductsModule } from '@/products/products.module';
import { StockController } from './stock.controller';
import { StockReservationsService } from './stock-reservations.service';
import { StockService } from './stock.service';

@Module({
  imports: [ProductsModule],
  controllers: [StockController],
  providers: [StockService, StockReservationsService],
  exports: [StockService, StockReservationsService],
})
export class StockModule {}
