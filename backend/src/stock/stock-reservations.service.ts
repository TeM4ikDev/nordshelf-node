import { InjectTransaction, Transactional } from '@nestjs-cls/transactional';
import { Injectable } from '@nestjs/common';
import { ReservationStatus } from '@prisma/client';
import { Tx } from '@/prisma/transaction';
import { InsufficientStockException, StockShortage } from './exceptions/stock.exceptions';

export interface RequestedItem {
  productId: number;
  quantity: number;
}

interface StockRow {
  productId: number;
  quantity: number;
  reserved: number;
}

interface ReservationRow {
  id: number;
  orderId: string;
  productId: number;
  quantity: number;
  status: ReservationStatus;
}

const EXPIRY_BATCH = 200;

@Injectable()
export class StockReservationsService {
  constructor(@InjectTransaction() private readonly db: Tx) {}

  @Transactional()
  async reserve(orderId: string, items: RequestedItem[], expiresAt: Date): Promise<void> {
    const merged = this.merge(items);
    const rows = await this.lockStock(merged.map((item) => item.productId));
    const byProduct = new Map(rows.map((row) => [row.productId, row]));

    const shortages: StockShortage[] = [];
    for (const item of merged) {
      const row = byProduct.get(item.productId);
      const available = row ? row.quantity - row.reserved : 0;
      if (available < item.quantity) {
        shortages.push({ productId: item.productId, requested: item.quantity, available: Math.max(0, available) });
      }
    }
    if (shortages.length > 0) {
      throw new InsufficientStockException(shortages);
    }

    for (const item of merged) {
      await this.db.stock.update({ where: { productId: item.productId }, data: { reserved: { increment: item.quantity } } });
    }
    await this.db.stockReservation.createMany({
      data: merged.map((item) => ({ orderId, productId: item.productId, quantity: item.quantity, expiresAt })),
    });
  }

  @Transactional()
  async release(orderId: string): Promise<void> {
    const held = (await this.lockReservations(orderId)).filter((row) => row.status === ReservationStatus.reserved);
    await this.lockStock(held.map((row) => row.productId));
    for (const row of held) {
      await this.db.stock.update({ where: { productId: row.productId }, data: { reserved: { decrement: row.quantity } } });
    }
    await this.setStatus(held, ReservationStatus.released);
  }

  @Transactional()
  async commit(orderId: string): Promise<boolean> {
    const pending = (await this.lockReservations(orderId)).filter(
      (row) => row.status !== ReservationStatus.committed && row.status !== ReservationStatus.returned,
    );
    if (pending.length === 0) {
      return true;
    }

    const byProduct = new Map((await this.lockStock(pending.map((row) => row.productId))).map((row) => [row.productId, row]));
    for (const row of pending) {
      if (row.status === ReservationStatus.released || row.status === ReservationStatus.expired) {
        const stock = byProduct.get(row.productId);
        if (!stock || stock.quantity - stock.reserved < row.quantity) {
          return false;
        }
      }
    }

    for (const row of pending) {
      const data =
        row.status === ReservationStatus.reserved
          ? { quantity: { decrement: row.quantity }, reserved: { decrement: row.quantity } }
          : { quantity: { decrement: row.quantity } };
      await this.db.stock.update({ where: { productId: row.productId }, data });
    }
    await this.setStatus(pending, ReservationStatus.committed);
    return true;
  }

  @Transactional()
  async returnToStock(orderId: string): Promise<void> {
    const committed = (await this.lockReservations(orderId)).filter((row) => row.status === ReservationStatus.committed);
    await this.lockStock(committed.map((row) => row.productId));
    for (const row of committed) {
      await this.db.stock.update({ where: { productId: row.productId }, data: { quantity: { increment: row.quantity } } });
    }
    await this.setStatus(committed, ReservationStatus.returned);
  }

  @Transactional()
  async expireDue(): Promise<number> {
    const rows = await this.db.$queryRaw<ReservationRow[]>`
      SELECT "id", "orderId", "productId", "quantity", "status"::text AS "status"
      FROM "StockReservation"
      WHERE "status" = 'reserved' AND "expiresAt" < now()
      ORDER BY "id"
      LIMIT ${EXPIRY_BATCH}
      FOR UPDATE SKIP LOCKED
    `;
    if (rows.length === 0) {
      return 0;
    }
    await this.lockStock(rows.map((row) => row.productId));
    for (const row of rows) {
      await this.db.stock.update({ where: { productId: row.productId }, data: { reserved: { decrement: row.quantity } } });
    }
    await this.setStatus(rows, ReservationStatus.expired);
    return rows.length;
  }

  private async lockStock(productIds: number[]): Promise<StockRow[]> {
    if (productIds.length === 0) {
      return [];
    }
    const sorted = [...new Set(productIds)].sort((a, b) => a - b);
    return this.db.$queryRaw<StockRow[]>`
      SELECT "productId", "quantity", "reserved"
      FROM "Stock"
      WHERE "productId" = ANY(${sorted}::int[])
      ORDER BY "productId"
      FOR UPDATE
    `;
  }

  private async lockReservations(orderId: string): Promise<ReservationRow[]> {
    return this.db.$queryRaw<ReservationRow[]>`
      SELECT "id", "orderId", "productId", "quantity", "status"::text AS "status"
      FROM "StockReservation"
      WHERE "orderId" = ${orderId}
      ORDER BY "productId"
      FOR UPDATE
    `;
  }

  private async setStatus(rows: ReservationRow[], status: ReservationStatus): Promise<void> {
    if (rows.length === 0) {
      return;
    }
    await this.db.stockReservation.updateMany({ where: { id: { in: rows.map((row) => row.id) } }, data: { status } });
  }

  private merge(items: RequestedItem[]): RequestedItem[] {
    const quantities = new Map<number, number>();
    for (const item of items) {
      quantities.set(item.productId, (quantities.get(item.productId) ?? 0) + item.quantity);
    }
    return [...quantities.entries()].map(([productId, quantity]) => ({ productId, quantity })).sort((a, b) => a.productId - b.productId);
  }
}
