import { ConflictException, UnprocessableEntityException } from '@nestjs/common';

export interface StockShortage {
  productId: number;
  requested: number;
  available: number;
}

export class InsufficientStockException extends ConflictException {
  constructor(shortages: StockShortage[]) {
    super({ message: 'Not enough stock for one or more items.', shortages });
  }
}

export class StockBelowReservedException extends UnprocessableEntityException {
  constructor(reserved: number) {
    super(`The quantity cannot be lower than the ${reserved} units already reserved.`);
  }
}
