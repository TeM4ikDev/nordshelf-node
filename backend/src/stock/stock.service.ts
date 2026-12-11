import { InjectTransaction, Transactional } from '@nestjs-cls/transactional';
import { Injectable } from '@nestjs/common';
import { ProductsService } from '@/products/products.service';
import { Tx } from '@/prisma/transaction';
import { StockEntity } from './dto/stock-response.dto';
import { StockBelowReservedException } from './exceptions/stock.exceptions';

@Injectable()
export class StockService {
  constructor(
    @InjectTransaction() private readonly db: Tx,
    private readonly products: ProductsService,
  ) {}

  async get(productId: number): Promise<StockEntity> {
    await this.products.getById(productId);
    const row = await this.db.stock.findUnique({ where: { productId } });
    return this.toEntity(productId, row?.quantity ?? 0, row?.reserved ?? 0);
  }

  @Transactional()
  async set(productId: number, quantity: number): Promise<StockEntity> {
    await this.products.getById(productId);
    const current = await this.db.stock.findUnique({ where: { productId } });
    const reserved = current?.reserved ?? 0;
    if (quantity < reserved) {
      throw new StockBelowReservedException(reserved);
    }
    const row = await this.db.stock.upsert({ where: { productId }, create: { productId, quantity }, update: { quantity } });
    return this.toEntity(productId, row.quantity, row.reserved);
  }

  private toEntity(productId: number, quantity: number, reserved: number): StockEntity {
    return { productId, quantity, reserved, available: quantity - reserved };
  }
}
