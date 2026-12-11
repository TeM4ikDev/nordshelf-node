import { Injectable } from '@nestjs/common';
import { AnalyticsQueriesService } from './analytics-queries.service';
import { OrderFunnel, RevenueRow } from './entities/analytics.entities';
import { bucketKeys, ReportPeriod } from './report-period';

const RATIO_PRECISION = 4;
const SALES_WINDOW_DAYS = 30;
const MILLISECONDS_IN_DAY = 86_400_000;

const ratio = (part: number, whole: number): number | null => (whole === 0 ? null : Number((part / whole).toFixed(RATIO_PRECISION)));

@Injectable()
export class ReportsService {
  constructor(private readonly analytics: AnalyticsQueriesService) {}

  async users(period: ReportPeriod) {
    const keys = bucketKeys(period);
    const [registrations, before, total] = await Promise.all([
      this.analytics.registrationsByPeriod(period),
      this.analytics.usersBefore(period.from),
      this.analytics.usersBefore(period.until),
    ]);
    const byPeriod = new Map(registrations.map((row) => [row.period, row.count]));

    let running = before;
    const series = keys.map((key) => {
      const count = byPeriod.get(key) ?? 0;
      running += count;
      return { period: key, registrations: count, usersTotal: running };
    });

    return {
      from: period.fromKey,
      to: period.toKey,
      interval: period.interval,
      registrations: registrations.reduce((sum, row) => sum + row.count, 0),
      usersTotal: total,
      series,
    };
  }

  async orders(period: ReportPeriod) {
    const keys = bucketKeys(period);
    const [funnel, stages, revenue, delivery] = await Promise.all([
      this.analytics.funnel(period),
      this.analytics.stageCountsByPeriod(period),
      this.analytics.revenueByPeriod(period),
      this.analytics.deliverySpeed(period),
    ]);

    const counts = new Map<string, Map<string, number>>();
    for (const row of stages) {
      const entry = counts.get(row.period) ?? new Map<string, number>();
      entry.set(row.stage, row.count);
      counts.set(row.period, entry);
    }

    return {
      from: period.fromKey,
      to: period.toKey,
      interval: period.interval,
      funnel,
      conversion: {
        createdToPaid: ratio(funnel.paid, funnel.created),
        paidToCompleted: ratio(funnel.completed, funnel.paid),
        createdToCompleted: ratio(funnel.completed, funnel.created),
        createdToCancelled: ratio(funnel.cancelled, funnel.created),
      },
      revenue: this.totals(revenue),
      series: keys.map((key) => this.point(key, counts.get(key), revenue)),
      delivery,
    };
  }

  async search(period: ReportPeriod, limit: number) {
    const keys = bucketKeys(period);
    const [series, top, empty] = await Promise.all([
      this.analytics.searchesByPeriod(period),
      this.analytics.topQueries(period, limit),
      this.analytics.queriesWithoutResults(period, limit),
    ]);
    const byPeriod = new Map(series.map((row) => [row.period, row]));
    const searches = series.reduce((sum, row) => sum + row.searches, 0);
    const withoutResults = series.reduce((sum, row) => sum + row.withoutResults, 0);

    return {
      from: period.fromKey,
      to: period.toKey,
      interval: period.interval,
      searches,
      withoutResults,
      withoutResultsShare: ratio(withoutResults, searches),
      series: keys.map((key) => ({
        period: key,
        searches: byPeriod.get(key)?.searches ?? 0,
        withoutResults: byPeriod.get(key)?.withoutResults ?? 0,
      })),
      topQueries: top.map((row) => ({ ...row, averageResults: Number(row.averageResults.toFixed(1)) })),
      queriesWithoutResults: empty,
    };
  }

  async products(period: ReportPeriod, limit: number) {
    bucketKeys(period);
    const since = new Date(Date.now() - SALES_WINDOW_DAYS * MILLISECONDS_IN_DAY);
    const [topProducts, runningOut] = await Promise.all([
      this.analytics.topSellers(period, limit),
      this.analytics.runningOut(since, SALES_WINDOW_DAYS, limit),
    ]);
    return {
      from: period.fromKey,
      to: period.toKey,
      interval: period.interval,
      topProducts,
      salesWindowDays: SALES_WINDOW_DAYS,
      runningOut,
    };
  }

  private totals(revenue: RevenueRow[]) {
    const byCurrency = new Map<string, { paidOrders: number; total: number; refundedOrders: number; refunded: number }>();
    for (const row of revenue) {
      const entry = byCurrency.get(row.currency) ?? { paidOrders: 0, total: 0, refundedOrders: 0, refunded: 0 };
      entry.paidOrders += row.paidOrders;
      entry.total += row.totalMinor;
      entry.refundedOrders += row.refundedOrders;
      entry.refunded += row.refundedMinor;
      byCurrency.set(row.currency, entry);
    }
    return [...byCurrency.entries()].map(([currency, sum]) => ({
      currency,
      paidOrders: sum.paidOrders,
      totalMinor: sum.total,
      averageMinor: Math.round(sum.total / Math.max(1, sum.paidOrders)),
      refundedOrders: sum.refundedOrders,
      refundedMinor: sum.refunded,
      netMinor: sum.total - sum.refunded,
    }));
  }

  private point(key: string, counts: Map<string, number> | undefined, revenue: RevenueRow[]) {
    const funnel: OrderFunnel = {
      created: counts?.get('placed') ?? 0,
      paid: counts?.get('paid') ?? 0,
      completed: counts?.get('delivered') ?? 0,
      cancelled: counts?.get('cancelled') ?? 0,
      paymentFailed: counts?.get('payment_failed') ?? 0,
      refunded: 0,
    };
    const { refunded, ...visible } = funnel;
    void refunded;
    return {
      period: key,
      ...visible,
      revenue: revenue
        .filter((row) => row.period === key)
        .map((row) => ({ currency: row.currency, totalMinor: row.totalMinor, refundedMinor: row.refundedMinor })),
    };
  }
}
