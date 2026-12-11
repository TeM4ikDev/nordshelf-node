import { OrderStatus, UserRole } from '@prisma/client';
import request from 'supertest';
import { OrdersTasks } from '@/orders/orders.tasks';
import { StockReservationsService } from '@/stock/stock-reservations.service';
import { OrderPaymentsService } from '@/orders/payments/order-payments.service';
import { createTestApp, createUser, TestContext } from '../helpers/app';
import { VALID_SIGNATURE } from '../helpers/fake-gateway';

const tag = (): string => `${Date.now()}${Math.floor(Math.random() * 1e5)}`;

describe('orders', () => {
  let ctx: TestContext;
  let admin: { id: string; accessToken: string };
  let categoryId: number;
  const http = () => request(ctx.app.getHttpServer());
  const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

  beforeAll(async () => {
    ctx = await createTestApp();
    admin = await createUser(ctx, UserRole.ADMIN);
    const category = await ctx.db.category.create({ data: { name: 'Orders', slug: `t-orders-${tag()}` } });
    categoryId = category.id;
  });

  afterAll(async () => {
    await ctx.db.order.deleteMany({ where: { userEmail: { endsWith: '@example.test' } } });
    await ctx.db.product.deleteMany({ where: { sku: { startsWith: 'T-' } } });
    await ctx.db.category.deleteMany({ where: { slug: { startsWith: 't-' } } });
    await ctx.db.user.deleteMany({ where: { email: { endsWith: '@example.test' } } });
    await ctx.app.close();
  });

  const makeProduct = async (quantity: number, priceMinor = 2000): Promise<number> => {
    const id = tag();
    const product = await ctx.db.product.create({
      data: {
        categoryId,
        sku: `T-${id}`,
        slug: `t-${id}`,
        name: `Order product ${id}`,
        priceMinor,
        currency: 'USD',
        status: 'active',
        stock: { create: { quantity } },
      },
    });
    return product.id;
  };

  const place = (token: string, items: { productId: number; quantity: number }[], key: string = tag()) =>
    http().post('/api/orders').set(bearer(token)).set('Idempotency-Key', key).send({ items });

  const stockOf = async (productId: number) => ctx.db.stock.findUniqueOrThrow({ where: { productId } });

  const pay = async (orderId: string, paidAt: Date = new Date()) => {
    const order = await ctx.db.order.findUniqueOrThrow({ where: { id: orderId } });
    await http()
      .post('/api/webhooks/stripe')
      .set('stripe-signature', VALID_SIGNATURE)
      .set('Content-Type', 'application/json')
      .send(
        JSON.stringify({
          eventId: `evt_${tag()}`,
          type: 'payment_intent.succeeded',
          paymentIntentId: order.paymentIntentId,
          occurredAt: paidAt.toISOString(),
          failureMessage: null,
        }),
      )
      .expect(200);
  };

  it('creates an order, reserves stock and returns the payment secret', async () => {
    const user = await createUser(ctx);
    const productId = await makeProduct(5);

    const response = await place(user.accessToken, [{ productId, quantity: 2 }]).expect(201);

    expect(response.body.status).toBe('payment_pending');
    expect(response.body.stage).toBe('placed');
    expect(response.body.totalMinor).toBe(4000);
    expect(response.body.clientSecret).toMatch(/_secret$/);
    expect(await stockOf(productId)).toMatchObject({ quantity: 5, reserved: 2 });
  });

  it('replays an order for the same idempotency key without reserving twice', async () => {
    const user = await createUser(ctx);
    const productId = await makeProduct(5);
    const key = tag();

    const first = await place(user.accessToken, [{ productId, quantity: 1 }], key).expect(201);
    const second = await place(user.accessToken, [{ productId, quantity: 1 }], key).expect(201);

    expect(second.body.id).toBe(first.body.id);
    expect(await stockOf(productId)).toMatchObject({ reserved: 1 });
  });

  it('refuses an order that exceeds the stock and reserves nothing', async () => {
    const user = await createUser(ctx);
    const productId = await makeProduct(1);

    const response = await place(user.accessToken, [{ productId, quantity: 2 }]).expect(409);

    expect(response.body.shortages).toEqual([{ productId, requested: 2, available: 1 }]);
    expect(await stockOf(productId)).toMatchObject({ reserved: 0 });
    expect(await ctx.db.order.count({ where: { userId: user.id } })).toBe(0);
  });

  it('sells the last unit to exactly one of two simultaneous buyers', async () => {
    const [alice, bob] = await Promise.all([createUser(ctx), createUser(ctx)]);
    const productId = await makeProduct(1);

    const results = await Promise.all([
      place(alice.accessToken, [{ productId, quantity: 1 }]),
      place(bob.accessToken, [{ productId, quantity: 1 }]),
    ]);

    expect(results.map((result) => result.status).sort()).toEqual([201, 409]);
    expect(await stockOf(productId)).toMatchObject({ quantity: 1, reserved: 1 });
    expect(await ctx.db.order.count({ where: { items: { some: { productId } } } })).toBe(1);
  });

  it('never oversells under many parallel buyers', async () => {
    const buyers = await Promise.all(Array.from({ length: 8 }, async () => createUser(ctx)));
    const productId = await makeProduct(3);

    const results = await Promise.all(buyers.map((buyer) => place(buyer.accessToken, [{ productId, quantity: 1 }])));

    expect(results.filter((result) => result.status === 201)).toHaveLength(3);
    expect(results.filter((result) => result.status === 409)).toHaveLength(5);
    expect(await stockOf(productId)).toMatchObject({ quantity: 3, reserved: 3 });
  });

  it('confirms an order on a payment webhook and commits the stock', async () => {
    const user = await createUser(ctx);
    const productId = await makeProduct(4);
    const order = (await place(user.accessToken, [{ productId, quantity: 3 }]).expect(201)).body;

    await pay(order.id);

    const confirmed = await http().get(`/api/orders/${order.id}`).set(bearer(user.accessToken)).expect(200);
    expect(confirmed.body.status).toBe('confirmed');
    expect(confirmed.body.stage).toBe('paid');
    expect(confirmed.body.nextStage).toBe('packing');
    expect(confirmed.body.history.map((entry: { stage: string }) => entry.stage)).toEqual(['placed', 'paid']);
    expect(await stockOf(productId)).toMatchObject({ quantity: 1, reserved: 0 });
  });

  it('ignores a repeated webhook', async () => {
    const user = await createUser(ctx);
    const productId = await makeProduct(2);
    const order = (await place(user.accessToken, [{ productId, quantity: 1 }]).expect(201)).body;
    const row = await ctx.db.order.findUniqueOrThrow({ where: { id: order.id } });
    const body = JSON.stringify({
      eventId: `evt_${tag()}`,
      type: 'payment_intent.succeeded',
      paymentIntentId: row.paymentIntentId,
      occurredAt: new Date().toISOString(),
      failureMessage: null,
    });

    for (let attempt = 0; attempt < 2; attempt += 1) {
      await http()
        .post('/api/webhooks/stripe')
        .set('stripe-signature', VALID_SIGNATURE)
        .set('Content-Type', 'application/json')
        .send(body)
        .expect(200);
    }

    expect(await stockOf(productId)).toMatchObject({ quantity: 1, reserved: 0 });
  });

  it('rejects a webhook with a bad signature', async () => {
    await http()
      .post('/api/webhooks/stripe')
      .set('stripe-signature', 'nope')
      .set('Content-Type', 'application/json')
      .send('{}')
      .expect(401);
    await http().post('/api/webhooks/stripe').set('Content-Type', 'application/json').send('{}').expect(401);
  });

  it('cancels an unpaid order, releases the stock and cancels the payment', async () => {
    const user = await createUser(ctx);
    const productId = await makeProduct(3);
    const order = (await place(user.accessToken, [{ productId, quantity: 2 }]).expect(201)).body;
    const row = await ctx.db.order.findUniqueOrThrow({ where: { id: order.id } });

    const cancelled = await http().post(`/api/orders/${order.id}/cancel`).set(bearer(user.accessToken)).expect(200);

    expect(cancelled.body.status).toBe('cancelled');
    expect(await stockOf(productId)).toMatchObject({ quantity: 3, reserved: 0 });
    expect(ctx.gateway.cancelled).toContain(row.paymentIntentId);
  });

  it('refunds and returns the goods when a paid order is cancelled before shipping', async () => {
    const user = await createUser(ctx);
    const productId = await makeProduct(3);
    const order = (await place(user.accessToken, [{ productId, quantity: 2 }]).expect(201)).body;
    await pay(order.id);
    expect(await stockOf(productId)).toMatchObject({ quantity: 1, reserved: 0 });

    const cancelled = await http().post(`/api/orders/${order.id}/cancel`).set(bearer(user.accessToken)).expect(200);

    expect(cancelled.body.status).toBe('cancelled');
    expect(cancelled.body.refundStatus).toBe('refunded');
    expect(await stockOf(productId)).toMatchObject({ quantity: 3, reserved: 0 });
    const row = await ctx.db.order.findUniqueOrThrow({ where: { id: order.id } });
    expect(ctx.gateway.refunded).toContain(row.paymentIntentId);
  });

  it('keeps the refund pending when the provider fails and retries it later', async () => {
    const user = await createUser(ctx);
    const productId = await makeProduct(2);
    const order = (await place(user.accessToken, [{ productId, quantity: 1 }]).expect(201)).body;
    await pay(order.id);

    ctx.gateway.failRefunds = true;
    const cancelled = await http().post(`/api/orders/${order.id}/cancel`).set(bearer(user.accessToken)).expect(200);
    expect(cancelled.body.refundStatus).toBe('pending');

    ctx.gateway.failRefunds = false;
    await ctx.app.get(OrderPaymentsService).retryRefunds();
    const after = await ctx.db.order.findUniqueOrThrow({ where: { id: order.id } });
    expect(after.refundStatus).toBe('refunded');
  });

  it('still confirms a payment that was made in time but reported late', async () => {
    const user = await createUser(ctx);
    const productId = await makeProduct(2);
    const order = (await place(user.accessToken, [{ productId, quantity: 1 }]).expect(201)).body;
    const expiry = new Date(Date.now() - 3_600_000);
    await ctx.db.order.update({ where: { id: order.id }, data: { paymentExpiresAt: expiry } });

    await pay(order.id, new Date(expiry.getTime() - 60_000));

    const confirmed = await ctx.db.order.findUniqueOrThrow({ where: { id: order.id } });
    expect(confirmed.status).toBe(OrderStatus.confirmed);
  });

  it('refunds a payment that arrives after the payment window', async () => {
    const user = await createUser(ctx);
    const productId = await makeProduct(2);
    const order = (await place(user.accessToken, [{ productId, quantity: 1 }]).expect(201)).body;
    await ctx.db.order.update({ where: { id: order.id }, data: { paymentExpiresAt: new Date(Date.now() - 3_600_000) } });

    await pay(order.id);

    const after = await ctx.db.order.findUniqueOrThrow({ where: { id: order.id } });
    expect(after.status).toBe(OrderStatus.payment_failed);
    expect(after.refundStatus).toBe('refunded');
    expect(await stockOf(productId)).toMatchObject({ quantity: 2, reserved: 0 });
  });

  it('expires an unpaid order after the payment window and frees the stock', async () => {
    const user = await createUser(ctx);
    const productId = await makeProduct(2);
    const order = (await place(user.accessToken, [{ productId, quantity: 2 }]).expect(201)).body;
    await ctx.db.order.update({ where: { id: order.id }, data: { paymentExpiresAt: new Date(Date.now() - 3_600_000) } });

    await ctx.app.get(OrderPaymentsService).expireUnpaid();

    const after = await ctx.db.order.findUniqueOrThrow({ where: { id: order.id } });
    expect(after.status).toBe(OrderStatus.payment_failed);
    expect(await stockOf(productId)).toMatchObject({ quantity: 2, reserved: 0 });
  });

  it('frees stock whose reservation expired', async () => {
    const user = await createUser(ctx);
    const productId = await makeProduct(2);
    const order = (await place(user.accessToken, [{ productId, quantity: 2 }]).expect(201)).body;
    await ctx.db.stockReservation.updateMany({ where: { orderId: order.id }, data: { expiresAt: new Date(Date.now() - 1000) } });

    await ctx.app.get(StockReservationsService).expireDue();

    expect(await stockOf(productId)).toMatchObject({ reserved: 0 });
  });

  it('cancels the order when the payment provider is down and releases the stock', async () => {
    const user = await createUser(ctx);
    const productId = await makeProduct(2);

    ctx.gateway.unavailable = true;
    await place(user.accessToken, [{ productId, quantity: 1 }]).expect(502);
    ctx.gateway.unavailable = false;

    expect(await stockOf(productId)).toMatchObject({ reserved: 0 });
    const orders = await ctx.db.order.findMany({ where: { userId: user.id } });
    expect(orders.map((order) => order.status)).toEqual([OrderStatus.cancelled]);
  });

  it('moves a paid order through delivery and keeps it admin-only', async () => {
    const user = await createUser(ctx);
    const productId = await makeProduct(2);
    const order = (await place(user.accessToken, [{ productId, quantity: 1 }]).expect(201)).body;
    await pay(order.id);

    await http().post(`/api/orders/${order.id}/delivery`).set(bearer(user.accessToken)).send({}).expect(403);
    await http().post(`/api/orders/${order.id}/delivery`).set(bearer(admin.accessToken)).send({ stage: 'shipped' }).expect(409);

    await http().post(`/api/orders/${order.id}/delivery`).set(bearer(admin.accessToken)).send({ stage: 'packing' }).expect(200);
    const shipped = await http().post(`/api/orders/${order.id}/delivery`).set(bearer(admin.accessToken)).send({}).expect(200);
    expect(shipped.body.stage).toBe('shipped');
    expect(shipped.body.status).toBe('shipped');
    expect(shipped.body.trackingNumber).toMatch(/^NS-\d{12}$/);

    await http().post(`/api/orders/${order.id}/cancel`).set(bearer(user.accessToken)).expect(409);

    for (const expected of ['in_transit', 'out_for_delivery', 'delivered']) {
      const step = await http().post(`/api/orders/${order.id}/delivery`).set(bearer(admin.accessToken)).send({}).expect(200);
      expect(step.body.stage).toBe(expected);
    }
    const done = await http().get(`/api/orders/${order.id}`).set(bearer(user.accessToken)).expect(200);
    expect(done.body.status).toBe('completed');
    expect(done.body.nextStage).toBeNull();
    await http().post(`/api/orders/${order.id}/delivery`).set(bearer(admin.accessToken)).send({}).expect(422);
  });

  it('shows customers only their own orders and hides the secret from admins', async () => {
    const owner = await createUser(ctx);
    const stranger = await createUser(ctx);
    const productId = await makeProduct(2);
    const order = (await place(owner.accessToken, [{ productId, quantity: 1 }]).expect(201)).body;

    await http().get(`/api/orders/${order.id}`).set(bearer(stranger.accessToken)).expect(404);
    await http().post(`/api/orders/${order.id}/cancel`).set(bearer(stranger.accessToken)).expect(404);

    const own = await http().get('/api/orders').set(bearer(owner.accessToken)).expect(200);
    expect(own.body.total).toBe(1);

    const asAdmin = await http().get(`/api/orders/${order.id}`).set(bearer(admin.accessToken)).expect(200);
    expect(asAdmin.body.clientSecret).toBeNull();
    const all = await http().get('/api/orders?status=payment_pending').set(bearer(admin.accessToken)).expect(200);
    expect(all.body.total).toBeGreaterThan(0);
  });

  it('keeps admins and analysts from placing orders', async () => {
    const productId = await makeProduct(1);
    await place(admin.accessToken, [{ productId, quantity: 1 }]).expect(403);
  });

  it('refuses inactive products and duplicate lines', async () => {
    const user = await createUser(ctx);
    const productId = await makeProduct(3);
    await ctx.db.product.update({ where: { id: productId }, data: { status: 'inactive' } });

    await place(user.accessToken, [{ productId, quantity: 1 }]).expect(422);

    const other = await makeProduct(3);
    await place(user.accessToken, [
      { productId: other, quantity: 1 },
      { productId: other, quantity: 1 },
    ]).expect(422);
  });

  it('has a job runner that does not fail on an idle system', async () => {
    await expect(ctx.app.get(OrdersTasks).run()).resolves.toBeUndefined();
  });
});
