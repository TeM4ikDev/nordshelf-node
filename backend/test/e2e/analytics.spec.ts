import { OrderStage, OrderStatus, UserRole } from '@prisma/client';
import request from 'supertest';
import { createTestApp, createUser, TestContext } from '../helpers/app';

const tag = (): string => `${Date.now()}${Math.floor(Math.random() * 1e5)}`;
const FROM = '2020-03-02';
const TO = '2020-03-08';
const at = (day: number, hours = 12): Date => new Date(Date.UTC(2020, 2, day, hours));

describe('analytics', () => {
  let ctx: TestContext;
  let analyst: { accessToken: string };
  let customer: { id: string; email: string; accessToken: string };
  let productId: number;
  const http = () => request(ctx.app.getHttpServer());
  const asAnalyst = () => ({ Authorization: `Bearer ${analyst.accessToken}` });
  const query = (extra = '') => `from=${FROM}&to=${TO}&interval=day${extra}`;

  const order = async (
    createdAt: Date,
    history: { stage: OrderStage; status: OrderStatus; at: Date }[],
    extra: Record<string, unknown> = {},
  ) => {
    const created = await ctx.db.order.create({
      data: {
        userId: customer.id,
        userEmail: customer.email,
        status: history[history.length - 1].status,
        stage: history[history.length - 1].stage,
        totalMinor: 5000,
        currency: 'USD',
        idempotencyKey: tag(),
        createdAt,
        items: { create: [{ productId, name: 'Analytics item', priceMinor: 2500, quantity: 2 }] },
        ...extra,
      },
    });
    await ctx.db.orderHistory.createMany({
      data: history.map((entry) => ({ orderId: created.id, stage: entry.stage, status: entry.status, createdAt: entry.at })),
    });
    return created;
  };

  beforeAll(async () => {
    ctx = await createTestApp();
    analyst = await createUser(ctx, UserRole.ANALYST);
    customer = await createUser(ctx);
    const category = await ctx.db.category.create({ data: { name: 'Stats', slug: `t-stats-${tag()}` } });
    const product = await ctx.db.product.create({
      data: {
        categoryId: category.id,
        sku: `T-${tag()}`,
        slug: `t-${tag()}`,
        name: 'Analytics item',
        priceMinor: 2500,
        currency: 'USD',
        status: 'active',
        stock: { create: { quantity: 10 } },
      },
    });
    productId = product.id;
    await ctx.db.user.update({ where: { id: customer.id }, data: { createdAt: at(3) } });

    await order(at(3), [
      { stage: OrderStage.placed, status: OrderStatus.payment_pending, at: at(3, 10) },
      { stage: OrderStage.paid, status: OrderStatus.confirmed, at: at(3, 11) },
      { stage: OrderStage.shipped, status: OrderStatus.shipped, at: at(3, 15) },
      { stage: OrderStage.delivered, status: OrderStatus.completed, at: at(4, 11) },
    ]);
    await order(
      at(3),
      [
        { stage: OrderStage.placed, status: OrderStatus.payment_pending, at: at(3, 10) },
        { stage: OrderStage.paid, status: OrderStatus.confirmed, at: at(3, 12) },
        { stage: OrderStage.cancelled, status: OrderStatus.cancelled, at: at(5, 9) },
      ],
      { refundStatus: 'refunded', refundedAt: at(5, 10) },
    );
    await order(at(4), [
      { stage: OrderStage.placed, status: OrderStatus.payment_pending, at: at(4, 10) },
      { stage: OrderStage.payment_failed, status: OrderStatus.payment_failed, at: at(4, 11) },
    ]);

    await ctx.db.searchLog.createMany({
      data: [
        { query: 'Zebra Lamp', filtered: false, results: 0, createdAt: at(3) },
        { query: 'zebra lamp', filtered: false, results: 0, createdAt: at(4) },
        { query: 'desk', filtered: false, results: 4, createdAt: at(4) },
        { query: 'desk', filtered: true, results: 2, createdAt: at(6) },
      ],
    });
  });

  afterAll(async () => {
    await ctx.db.searchLog.deleteMany({ where: { createdAt: { lt: new Date('2021-01-01') } } });
    await ctx.db.order.deleteMany({ where: { userId: customer.id } });
    await ctx.db.product.deleteMany({ where: { sku: { startsWith: 'T-' } } });
    await ctx.db.category.deleteMany({ where: { slug: { startsWith: 't-' } } });
    await ctx.db.user.deleteMany({ where: { email: { endsWith: '@example.test' } } });
    await ctx.app.close();
  });

  it('keeps reports away from customers', async () => {
    await http().get(`/api/analytics/orders?${query()}`).expect(401);
    await http()
      .get(`/api/analytics/orders?${query()}`)
      .set({ Authorization: `Bearer ${customer.accessToken}` })
      .expect(403);
  });

  it('builds the order funnel, conversion and revenue', async () => {
    const response = await http().get(`/api/analytics/orders?${query()}`).set(asAnalyst()).expect(200);
    const report = response.body;

    expect(report.funnel).toEqual({ created: 3, paid: 2, completed: 1, cancelled: 1, paymentFailed: 1, refunded: 1 });
    expect(report.conversion).toEqual({
      createdToPaid: 0.6667,
      paidToCompleted: 0.5,
      createdToCompleted: 0.3333,
      createdToCancelled: 0.3333,
    });
    expect(report.revenue).toEqual([
      { currency: 'USD', paidOrders: 2, totalMinor: 10000, averageMinor: 5000, refundedOrders: 1, refundedMinor: 5000, netMinor: 5000 },
    ]);
  });

  it('returns a daily series with an entry for every day', async () => {
    const response = await http().get(`/api/analytics/orders?${query()}`).set(asAnalyst()).expect(200);
    const series = response.body.series;

    expect(series).toHaveLength(7);
    expect(series[0]).toMatchObject({ period: '2020-03-02', created: 0, paid: 0 });
    expect(series[1]).toMatchObject({ period: '2020-03-03', created: 2, paid: 2 });
    expect(series[1].revenue).toEqual([{ currency: 'USD', totalMinor: 10000, refundedMinor: 0 }]);
    expect(series[3]).toMatchObject({ period: '2020-03-05', cancelled: 1 });
    expect(series[3].revenue).toEqual([{ currency: 'USD', totalMinor: 0, refundedMinor: 5000 }]);
  });

  it('measures how fast orders ship and arrive', async () => {
    const response = await http().get(`/api/analytics/orders?${query()}`).set(asAnalyst()).expect(200);
    expect(response.body.delivery).toEqual({ shippedOrders: 1, hoursToShip: 4, deliveredOrders: 1, hoursToDeliver: 24 });
  });

  it('groups weeks from Monday', async () => {
    const response = await http().get(`/api/analytics/orders?from=${FROM}&to=${TO}&interval=week`).set(asAnalyst()).expect(200);
    expect(response.body.series.map((point: { period: string }) => point.period)).toEqual(['2020-03-02']);
    expect(response.body.series[0].created).toBe(3);
  });

  it('counts registrations and the running total', async () => {
    const response = await http().get(`/api/analytics/users?${query()}`).set(asAnalyst()).expect(200);
    const report = response.body;

    expect(report.registrations).toBe(1);
    const day = report.series.find((point: { period: string }) => point.period === '2020-03-03');
    expect(day.registrations).toBe(1);
    expect(report.series[0].usersTotal).toBe(day.usersTotal - 1);
    expect(report.usersTotal).toBeGreaterThanOrEqual(day.usersTotal);
  });

  it('reports searches, the share without results and top queries', async () => {
    const response = await http().get(`/api/analytics/search?${query()}`).set(asAnalyst()).expect(200);
    const report = response.body;

    expect(report.searches).toBe(4);
    expect(report.withoutResults).toBe(2);
    expect(report.withoutResultsShare).toBe(0.5);
    expect(report.topQueries[0]).toEqual({ query: 'desk', searches: 2, averageResults: 3 });
    expect(report.queriesWithoutResults).toEqual([{ query: 'zebra lamp', searches: 2, averageResults: 0 }]);
  });

  it('lists the best sellers and what runs out soon', async () => {
    const response = await http().get(`/api/analytics/products?${query()}`).set(asAnalyst()).expect(200);
    const report = response.body;

    expect(report.topProducts).toEqual([{ productId, name: 'Analytics item', currency: 'USD', units: 2, revenueMinor: 5000 }]);
    expect(report.salesWindowDays).toBe(30);
    expect(report.runningOut).toEqual([]);
  });

  it('rejects a reversed or too long period', async () => {
    await http().get('/api/analytics/orders?from=2020-03-08&to=2020-03-02').set(asAnalyst()).expect(422);
    await http().get('/api/analytics/orders?from=1990-01-01&to=2020-01-01&interval=day').set(asAnalyst()).expect(422);
    await http().get('/api/analytics/orders?from=nonsense').set(asAnalyst()).expect(422);
  });
});
