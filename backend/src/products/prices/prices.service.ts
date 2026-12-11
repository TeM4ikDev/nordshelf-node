import { InjectTransaction, Transactional } from '@nestjs-cls/transactional';
import { Injectable } from '@nestjs/common';
import { ProductPriceHistory } from '@prisma/client';
import { Tx } from '@/prisma/transaction';
import { PriceHistory, PricePoint, ProductEntity } from '../entities/product.entities';
import { LastPricePointException, PricePointNotFoundException } from '../exceptions/product.exceptions';
import { ProductsService } from '../products.service';

const MILLISECONDS_IN_DAY = 86_400_000;

@Injectable()
export class PricesService {
  constructor(
    @InjectTransaction() private readonly db: Tx,
    private readonly products: ProductsService,
  ) {}

  async publicHistory(idOrSlug: string, days: number): Promise<PriceHistory> {
    return this.build(await this.products.findPublic(idOrSlug), days, false);
  }

  async adminHistory(productId: number, days: number): Promise<PriceHistory> {
    return this.build(await this.products.getById(productId), days, true);
  }

  @Transactional()
  async setPrice(productId: number, priceMinor: number): Promise<ProductEntity> {
    const current = await this.products.getById(productId);
    const updated = await this.products.setPriceColumn(productId, priceMinor);
    if (priceMinor !== current.priceMinor) {
      await this.db.productPriceHistory.create({ data: { productId, priceMinor } });
    }
    return updated;
  }

  @Transactional()
  async editPoint(productId: number, pointId: number, priceMinor: number): Promise<void> {
    await this.requirePoint(productId, pointId);
    await this.db.productPriceHistory.update({ where: { id: pointId }, data: { priceMinor } });
    await this.syncProductPrice(productId);
  }

  @Transactional()
  async deletePoint(productId: number, pointId: number): Promise<void> {
    await this.requirePoint(productId, pointId);
    if ((await this.db.productPriceHistory.count({ where: { productId } })) <= 1) {
      throw new LastPricePointException();
    }
    await this.db.productPriceHistory.delete({ where: { id: pointId } });
    await this.syncProductPrice(productId);
  }

  private async requirePoint(productId: number, pointId: number): Promise<ProductPriceHistory> {
    await this.products.getById(productId);
    const point = await this.db.productPriceHistory.findFirst({ where: { id: pointId, productId } });
    if (!point) {
      throw new PricePointNotFoundException();
    }
    return point;
  }

  private async syncProductPrice(productId: number): Promise<void> {
    const latest = await this.db.productPriceHistory.findFirst({ where: { productId }, orderBy: [{ recordedAt: 'desc' }, { id: 'desc' }] });
    if (latest) {
      await this.products.setPriceColumn(productId, latest.priceMinor);
    }
  }

  private async build(product: ProductEntity, days: number, withIds: boolean): Promise<PriceHistory> {
    const to = new Date();
    const from = new Date(to.getTime() - days * MILLISECONDS_IN_DAY);
    const rows = await this.db.productPriceHistory.findMany({
      where: { productId: product.id, recordedAt: { gte: from } },
      orderBy: [{ recordedAt: 'asc' }, { id: 'asc' }],
    });
    const points: PricePoint[] = rows.map((row) => ({
      id: withIds ? row.id : null,
      priceMinor: row.priceMinor,
      recordedAt: row.recordedAt,
    }));
    const before = await this.db.productPriceHistory.findFirst({
      where: { productId: product.id, recordedAt: { lt: from } },
      orderBy: [{ recordedAt: 'desc' }, { id: 'desc' }],
    });
    if (before) {
      points.unshift({ id: withIds ? before.id : null, priceMinor: before.priceMinor, recordedAt: from });
    }
    if (points.length === 0) {
      points.push({ id: null, priceMinor: product.priceMinor, recordedAt: from });
    }
    return { currency: product.currency, from, to, points };
  }
}
