import { NotificationStatus, UserRole } from '@prisma/client';
import request from 'supertest';
import { NotificationsService } from '@/notifications/notifications.service';
import { MailService } from '@/mail/mail.service';
import { createTestApp, createUser, TestContext } from '../helpers/app';
import { VALID_SIGNATURE } from '../helpers/fake-gateway';

const tag = (): string => `${Date.now()}${Math.floor(Math.random() * 1e5)}`;

describe('notifications', () => {
  let ctx: TestContext;
  let admin: { id: string; accessToken: string };
  let categoryId: number;
  const http = () => request(ctx.app.getHttpServer());
  const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

  beforeAll(async () => {
    ctx = await createTestApp();
    admin = await createUser(ctx, UserRole.ADMIN);
    categoryId = (await ctx.db.category.create({ data: { name: 'Notes', slug: `t-notes-${tag()}` } })).id;
  });

  afterAll(async () => {
    await ctx.db.notification.deleteMany({ where: { recipient: { endsWith: '@example.test' } } });
    await ctx.db.order.deleteMany({ where: { userEmail: { endsWith: '@example.test' } } });
    await ctx.db.product.deleteMany({ where: { sku: { startsWith: 'T-' } } });
    await ctx.db.category.deleteMany({ where: { slug: { startsWith: 't-' } } });
    await ctx.db.user.deleteMany({ where: { email: { endsWith: '@example.test' } } });
    await ctx.app.close();
  });

  const recordsFor = async (email: string) => ctx.db.notification.findMany({ where: { recipient: email }, orderBy: { createdAt: 'asc' } });

  it('sends a welcome mail and keeps the history when a user registers', async () => {
    const email = `welcome${tag()}@example.test`;
    await http().post('/api/auth/register').send({ name: 'Alice', email, password: 'correct-horse-battery' }).expect(201);

    const records = await recordsFor(email);
    expect(records.map((record) => record.event)).toEqual(['user.registered']);
    expect(records[0]).toMatchObject({ status: NotificationStatus.sent, attempts: 1, channel: 'email' });
    expect(ctx.mail.sent.some((mail) => mail.to === email && mail.subject === 'Welcome to Nordshelf')).toBe(true);
  });

  it('mails the customer through the whole order life', async () => {
    const user = await createUser(ctx);
    const id = tag();
    const product = await ctx.db.product.create({
      data: {
        categoryId,
        sku: `T-${id}`,
        slug: `t-${id}`,
        name: 'Notified',
        priceMinor: 1000,
        currency: 'USD',
        status: 'active',
        stock: { create: { quantity: 3 } },
      },
    });
    const order = (
      await http()
        .post('/api/orders')
        .set(bearer(user.accessToken))
        .set('Idempotency-Key', tag())
        .send({ items: [{ productId: product.id, quantity: 1 }] })
        .expect(201)
    ).body;
    const row = await ctx.db.order.findUniqueOrThrow({ where: { id: order.id } });

    await http()
      .post('/api/webhooks/stripe')
      .set('stripe-signature', VALID_SIGNATURE)
      .set('Content-Type', 'application/json')
      .send(
        JSON.stringify({
          eventId: `evt_${tag()}`,
          type: 'payment_intent.succeeded',
          paymentIntentId: row.paymentIntentId,
          occurredAt: new Date().toISOString(),
          failureMessage: null,
        }),
      )
      .expect(200);

    for (let step = 0; step < 5; step += 1) {
      await http().post(`/api/orders/${order.id}/delivery`).set(bearer(admin.accessToken)).send({}).expect(200);
    }

    const events = (await recordsFor(user.email)).map((record) => record.event);
    expect(events).toEqual(['order.confirmed', 'order.shipped', 'order.completed']);
    const shipped = ctx.mail.sent.find((mail) => mail.to === user.email && mail.subject === 'Your order has shipped');
    expect(shipped?.text).toMatch(/Tracking number: NS-\d{12}/);
  });

  it('mails about a cancelled order and a refund', async () => {
    const user = await createUser(ctx);
    const id = tag();
    const product = await ctx.db.product.create({
      data: {
        categoryId,
        sku: `T-${id}`,
        slug: `t-${id}`,
        name: 'Cancelled',
        priceMinor: 1000,
        currency: 'USD',
        status: 'active',
        stock: { create: { quantity: 3 } },
      },
    });
    const order = (
      await http()
        .post('/api/orders')
        .set(bearer(user.accessToken))
        .set('Idempotency-Key', tag())
        .send({ items: [{ productId: product.id, quantity: 1 }] })
        .expect(201)
    ).body;

    await http().post(`/api/orders/${order.id}/cancel`).set(bearer(user.accessToken)).expect(200);

    expect((await recordsFor(user.email)).map((record) => record.event)).toEqual(['order.cancelled']);
  });

  it('retries a failed delivery and gives up after the last attempt', async () => {
    const email = `retry${tag()}@example.test`;
    const mail = ctx.app.get(MailService);
    const original = mail.send.bind(mail);
    const service = ctx.app.get(NotificationsService);

    mail.send = async () => {
      throw new Error('smtp down');
    };
    try {
      const first = await service.notify('user.registered', email, { userId: 'u', email, name: 'Retry' });
      expect(first).toMatchObject({ status: NotificationStatus.retrying, attempts: 1, error: 'smtp down' });

      await ctx.db.notification.update({ where: { id: first.id }, data: { nextAttemptAt: new Date(Date.now() - 1000) } });
      await service.retryDue();
      await ctx.db.notification.update({ where: { id: first.id }, data: { nextAttemptAt: new Date(Date.now() - 1000) } });
      await service.retryDue();

      const failed = await ctx.db.notification.findUniqueOrThrow({ where: { id: first.id } });
      expect(failed).toMatchObject({ status: NotificationStatus.failed, attempts: 3 });
    } finally {
      mail.send = original;
    }
  });

  it('sends a notification that was queued but never dispatched', async () => {
    const email = `stale${tag()}@example.test`;
    const queued = await ctx.db.notification.create({
      data: {
        event: 'user.registered',
        recipient: email,
        payload: { userId: 'u', email, name: 'Stale' },
        status: NotificationStatus.pending,
        createdAt: new Date(Date.now() - 120_000),
      },
    });

    await ctx.app.get(NotificationsService).retryDue();

    const after = await ctx.db.notification.findUniqueOrThrow({ where: { id: queued.id } });
    expect(after.status).toBe(NotificationStatus.sent);
    expect(ctx.mail.lastTo(email)?.subject).toBe('Welcome to Nordshelf');
  });

  it('leaves no notification behind when the registration is refused', async () => {
    const email = `dup${tag()}@example.test`;
    await http().post('/api/auth/register').send({ name: 'Dup', email, password: 'correct-horse-battery' }).expect(201);
    await http().post('/api/auth/register').send({ name: 'Dup', email, password: 'correct-horse-battery' }).expect(409);

    expect(await ctx.db.notification.count({ where: { recipient: email } })).toBe(1);
  });

  it('lets an admin replay a failed notification', async () => {
    const email = `replay${tag()}@example.test`;
    const failed = await ctx.db.notification.create({
      data: {
        event: 'user.registered',
        recipient: email,
        payload: { userId: 'u', email, name: 'Replay' },
        status: NotificationStatus.failed,
        attempts: 3,
      },
    });

    const response = await http().post(`/api/notifications/${failed.id}/replay`).set(bearer(admin.accessToken)).expect(200);

    expect(response.body.status).toBe('sent');
    expect(response.body.attempts).toBe(1);
  });

  it('shows the history to admins and analysts only', async () => {
    const customer = await createUser(ctx);
    const analyst = await createUser(ctx, UserRole.ANALYST);

    await http().get('/api/notifications').set(bearer(customer.accessToken)).expect(403);
    const listed = await http().get('/api/notifications?page=1&perPage=5').set(bearer(analyst.accessToken)).expect(200);
    expect(listed.body.total).toBeGreaterThan(0);
    expect(listed.body.data.length).toBeLessThanOrEqual(5);
    await http().post(`/api/notifications/${listed.body.data[0].id}/replay`).set(bearer(analyst.accessToken)).expect(403);
  });
});
