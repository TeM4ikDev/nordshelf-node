import { InjectTransaction } from '@nestjs-cls/transactional';
import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { Tx } from '@/prisma/transaction';
import {
  CountByPeriod,
  DeliverySpeed,
  OrderFunnel,
  QueryStat,
  RevenueRow,
  RunningOutProduct,
  SearchCountByPeriod,
  StageCount,
  TopProduct,
} from './entities/analytics.entities';
import { ReportInterval, ReportPeriod } from './report-period';

const HOURS_PRECISION = 2;
const DAYS_PRECISION = 1;
const SECONDS_IN_HOUR = 3600;

const trunc = (interval: ReportInterval, column: string): Prisma.Sql =>
  Prisma.sql`to_char(date_trunc(${Prisma.raw(`'${interval}'`)}, ${Prisma.raw(column)}), 'YYYY-MM-DD')`;

const round = (value: number | null, precision: number): number | null => (value === null ? null : Number(value.toFixed(precision)));

@Injectable()
export class AnalyticsQueriesService {
  constructor(@InjectTransaction() private readonly db: Tx) {}

  async registrationsByPeriod(period: ReportPeriod): Promise<CountByPeriod[]> {
    return this.db.$queryRaw<CountByPeriod[]>`
      SELECT ${trunc(period.interval, '"createdAt"')} AS "period", count(*)::int AS "count"
      FROM "User"
      WHERE "createdAt" >= ${period.from} AND "createdAt" < ${period.until}
      GROUP BY 1
    `;
  }

  async usersBefore(moment: Date): Promise<number> {
    return this.db.user.count({ where: { createdAt: { lt: moment } } });
  }

  async funnel(period: ReportPeriod): Promise<OrderFunnel> {
    const rows = await this.db.$queryRaw<OrderFunnel[]>`
      SELECT
        count(*)::int AS "created",
        (count(*) FILTER (WHERE EXISTS (SELECT 1 FROM "OrderHistory" h WHERE h."orderId" = o."id" AND h."stage" = 'paid')))::int AS "paid",
        (count(*) FILTER (WHERE EXISTS (SELECT 1 FROM "OrderHistory" h WHERE h."orderId" = o."id" AND h."stage" = 'delivered')))::int AS "completed",
        (count(*) FILTER (WHERE EXISTS (SELECT 1 FROM "OrderHistory" h WHERE h."orderId" = o."id" AND h."stage" = 'cancelled')))::int AS "cancelled",
        (count(*) FILTER (WHERE EXISTS (SELECT 1 FROM "OrderHistory" h WHERE h."orderId" = o."id" AND h."stage" = 'payment_failed')))::int AS "paymentFailed",
        (count(*) FILTER (WHERE o."refundStatus" = 'refunded'))::int AS "refunded"
      FROM "Order" o
      WHERE o."createdAt" >= ${period.from} AND o."createdAt" < ${period.until}
    `;
    return rows[0];
  }

  async stageCountsByPeriod(period: ReportPeriod): Promise<StageCount[]> {
    return this.db.$queryRaw<StageCount[]>`
      SELECT ${trunc(period.interval, '"createdAt"')} AS "period", "stage"::text AS "stage", count(*)::int AS "count"
      FROM "OrderHistory"
      WHERE "stage" IN ('placed', 'paid', 'delivered', 'cancelled', 'payment_failed')
        AND "createdAt" >= ${period.from} AND "createdAt" < ${period.until}
      GROUP BY 1, 2
    `;
  }

  async revenueByPeriod(period: ReportPeriod): Promise<RevenueRow[]> {
    const paid = await this.db.$queryRaw<{ period: string; currency: string; orders: number; total: number }[]>`
      SELECT ${trunc(period.interval, 'h."createdAt"')} AS "period", o."currency" AS "currency",
        count(*)::int AS "orders", COALESCE(sum(o."totalMinor"), 0)::float8 AS "total"
      FROM "OrderHistory" h
      JOIN "Order" o ON o."id" = h."orderId"
      WHERE h."stage" = 'paid' AND h."createdAt" >= ${period.from} AND h."createdAt" < ${period.until}
      GROUP BY 1, 2
    `;
    const refunded = await this.db.$queryRaw<{ period: string; currency: string; orders: number; total: number }[]>`
      SELECT ${trunc(period.interval, 'o."refundedAt"')} AS "period", o."currency" AS "currency",
        count(*)::int AS "orders", COALESCE(sum(o."totalMinor"), 0)::float8 AS "total"
      FROM "Order" o
      WHERE o."refundedAt" >= ${period.from} AND o."refundedAt" < ${period.until}
      GROUP BY 1, 2
    `;

    const rows = new Map<string, RevenueRow>();
    const rowFor = (periodKey: string, currency: string): RevenueRow => {
      const key = `${periodKey}|${currency}`;
      const existing = rows.get(key);
      if (existing) {
        return existing;
      }
      const created: RevenueRow = { period: periodKey, currency, paidOrders: 0, totalMinor: 0, refundedOrders: 0, refundedMinor: 0 };
      rows.set(key, created);
      return created;
    };
    for (const entry of paid) {
      const row = rowFor(entry.period, entry.currency);
      row.paidOrders += entry.orders;
      row.totalMinor += entry.total;
    }
    for (const entry of refunded) {
      const row = rowFor(entry.period, entry.currency);
      row.refundedOrders += entry.orders;
      row.refundedMinor += entry.total;
    }
    return [...rows.values()];
  }

  async deliverySpeed(period: ReportPeriod): Promise<DeliverySpeed> {
    const speed = async (stage: 'shipped' | 'delivered'): Promise<{ orders: number; hours: number | null }> => {
      const rows = await this.db.$queryRaw<{ orders: number; hours: number | null }[]>`
        SELECT count(*)::int AS "orders",
          avg(extract(epoch FROM (s."createdAt" - p."createdAt")) / ${SECONDS_IN_HOUR})::float8 AS "hours"
        FROM "OrderHistory" s
        JOIN "OrderHistory" p ON p."orderId" = s."orderId" AND p."stage" = 'paid'
        WHERE s."stage"::text = ${stage} AND s."createdAt" >= ${period.from} AND s."createdAt" < ${period.until}
      `;
      return rows[0];
    };
    const shipped = await speed('shipped');
    const delivered = await speed('delivered');
    return {
      shippedOrders: shipped.orders,
      hoursToShip: round(shipped.hours, HOURS_PRECISION),
      deliveredOrders: delivered.orders,
      hoursToDeliver: round(delivered.hours, HOURS_PRECISION),
    };
  }

  async searchesByPeriod(period: ReportPeriod): Promise<SearchCountByPeriod[]> {
    return this.db.$queryRaw<SearchCountByPeriod[]>`
      SELECT ${trunc(period.interval, '"createdAt"')} AS "period", count(*)::int AS "searches",
        (count(*) FILTER (WHERE "results" = 0))::int AS "withoutResults"
      FROM "SearchLog"
      WHERE "createdAt" >= ${period.from} AND "createdAt" < ${period.until}
      GROUP BY 1
    `;
  }

  async topQueries(period: ReportPeriod, limit: number): Promise<QueryStat[]> {
    return this.db.$queryRaw<QueryStat[]>`
      SELECT lower("query") AS "query", count(*)::int AS "searches", avg("results")::float8 AS "averageResults"
      FROM "SearchLog"
      WHERE "query" <> '' AND "createdAt" >= ${period.from} AND "createdAt" < ${period.until}
      GROUP BY lower("query")
      ORDER BY "searches" DESC, "query"
      LIMIT ${limit}
    `;
  }

  async queriesWithoutResults(period: ReportPeriod, limit: number): Promise<QueryStat[]> {
    return this.db.$queryRaw<QueryStat[]>`
      SELECT lower("query") AS "query", count(*)::int AS "searches", 0::float8 AS "averageResults"
      FROM "SearchLog"
      WHERE "query" <> '' AND "results" = 0 AND "createdAt" >= ${period.from} AND "createdAt" < ${period.until}
      GROUP BY lower("query")
      ORDER BY "searches" DESC, "query"
      LIMIT ${limit}
    `;
  }

  async topSellers(period: ReportPeriod, limit: number): Promise<TopProduct[]> {
    return this.db.$queryRaw<TopProduct[]>`
      SELECT oi."productId" AS "productId", max(oi."name") AS "name", o."currency" AS "currency",
        sum(oi."quantity")::int AS "units", sum(oi."priceMinor" * oi."quantity")::float8 AS "revenueMinor"
      FROM "OrderItem" oi
      JOIN "Order" o ON o."id" = oi."orderId"
      JOIN "OrderHistory" p ON p."orderId" = o."id" AND p."stage" = 'paid'
      WHERE p."createdAt" >= ${period.from} AND p."createdAt" < ${period.until}
        AND o."refundStatus" IS DISTINCT FROM 'refunded'
      GROUP BY oi."productId", o."currency"
      ORDER BY "revenueMinor" DESC, "productId"
      LIMIT ${limit}
    `;
  }

  async runningOut(since: Date, windowDays: number, limit: number): Promise<RunningOutProduct[]> {
    const rows = await this.db.$queryRaw<{ productId: number; name: string; available: number; soldLastDays: number; daysLeft: number }[]>`
      SELECT sold."productId" AS "productId", pr."name" AS "name", (s."quantity" - s."reserved")::int AS "available",
        sold."units"::int AS "soldLastDays",
        ((s."quantity" - s."reserved")::float8 / (sold."units"::float8 / ${windowDays})) AS "daysLeft"
      FROM (
        SELECT oi."productId", sum(oi."quantity") AS "units"
        FROM "OrderItem" oi
        JOIN "Order" o ON o."id" = oi."orderId"
        JOIN "OrderHistory" p ON p."orderId" = o."id" AND p."stage" = 'paid'
        WHERE p."createdAt" >= ${since} AND o."refundStatus" IS DISTINCT FROM 'refunded'
        GROUP BY oi."productId"
      ) sold
      JOIN "Stock" s ON s."productId" = sold."productId"
      JOIN "Product" pr ON pr."id" = sold."productId" AND pr."deletedAt" IS NULL
      ORDER BY "daysLeft", sold."productId"
      LIMIT ${limit}
    `;
    return rows.map((row) => ({ ...row, daysLeft: Number(row.daysLeft.toFixed(DAYS_PRECISION)) }));
  }
}
