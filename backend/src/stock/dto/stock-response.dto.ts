import { ApiProperty } from '@nestjs/swagger';

export interface StockEntity {
  productId: number;
  quantity: number;
  reserved: number;
  available: number;
}

export class StockResponseDto {
  @ApiProperty({ type: Number })
  productId: number;
  @ApiProperty({ type: Number })
  quantity: number;
  @ApiProperty({ type: Number })
  reserved: number;
  @ApiProperty({ type: Number })
  available: number;

  static from(stock: StockEntity): StockResponseDto {
    return {
      productId: stock.productId,
      quantity: stock.quantity,
      reserved: stock.reserved,
      available: stock.available,
    };
  }
}
