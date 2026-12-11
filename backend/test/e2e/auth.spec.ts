import { UserRole } from '@prisma/client';
import request from 'supertest';
import { createTestApp, TestContext } from '../helpers/app';

const PASSWORD = 'correct-horse-battery';
const unique = (): string => `u${Date.now()}${Math.floor(Math.random() * 1e6)}@example.test`;

describe('auth', () => {
  let ctx: TestContext;
  const http = () => request(ctx.app.getHttpServer());

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  afterAll(async () => {
    await ctx.db.user.deleteMany({ where: { email: { endsWith: '@example.test' } } });
    await ctx.app.close();
  });

  const registerVerified = async (email = unique()): Promise<string> => {
    await http().post('/api/auth/register').send({ name: 'Alice', email, password: PASSWORD }).expect(201);
    const mail = ctx.mail.verificationFor(email);
    const token = /token=([a-f0-9]+)/.exec(mail?.text ?? '')?.[1];
    await http().post('/api/auth/verify-email').send({ token }).expect(200);
    return email;
  };

  const login = async (email: string): Promise<{ accessToken: string; refreshToken: string }> => {
    const response = await http().post('/api/auth/login').send({ email, password: PASSWORD }).expect(200);
    return response.body;
  };

  it('registers a user and sends a verification mail', async () => {
    const email = unique();
    const response = await http().post('/api/auth/register').send({ name: 'Alice', email, password: PASSWORD }).expect(201);

    expect(response.body.email).toBe(email);
    expect(response.body.role).toBe('USER');
    expect(response.body).not.toHaveProperty('passwordHash');
    expect(ctx.mail.verificationFor(email)?.text).toContain('/verify-email?token=');
  });

  it('rejects a duplicate email', async () => {
    const email = await registerVerified();
    const response = await http().post('/api/auth/register').send({ name: 'Bob', email, password: PASSWORD }).expect(409);
    expect(response.body.error).toBeDefined();
  });

  it('answers validation errors with the field map', async () => {
    const response = await http().post('/api/auth/register').send({ name: '', email: 'nope', password: 'short' }).expect(422);
    expect(response.body.error).toBeDefined();
    expect(Object.keys(response.body.errors)).toEqual(expect.arrayContaining(['name', 'email', 'password']));
  });

  it('refuses login before the email is verified', async () => {
    const email = unique();
    await http().post('/api/auth/register').send({ name: 'Alice', email, password: PASSWORD }).expect(201);
    await http().post('/api/auth/login').send({ email, password: PASSWORD }).expect(403);
  });

  it('refuses a wrong password with 401', async () => {
    const email = await registerVerified();
    await http().post('/api/auth/login').send({ email, password: 'wrong-password' }).expect(401);
  });

  it('logs in and reads the profile', async () => {
    const email = await registerVerified();
    const tokens = await login(email);

    const profile = await http().get('/api/auth/profile').set('Authorization', `Bearer ${tokens.accessToken}`).expect(200);
    expect(profile.body.email).toBe(email);
    await http().get('/api/users/me').set('Authorization', `Bearer ${tokens.accessToken}`).expect(200);
  });

  it('rejects requests without a token', async () => {
    await http().get('/api/auth/profile').expect(401);
  });

  it('rotates the refresh token on every refresh', async () => {
    const email = await registerVerified();
    const first = await login(email);

    const refreshed = await http().post('/api/auth/refresh').send({ refreshToken: first.refreshToken }).expect(200);
    expect(refreshed.body.refreshToken).not.toBe(first.refreshToken);
    await http().get('/api/auth/profile').set('Authorization', `Bearer ${refreshed.body.accessToken}`).expect(200);

    const again = await http().post('/api/auth/refresh').send({ refreshToken: refreshed.body.refreshToken }).expect(200);
    expect(again.body.refreshToken).not.toBe(refreshed.body.refreshToken);
  });

  it('ends the whole session when a rotated refresh token is used again', async () => {
    const email = await registerVerified();
    const first = await login(email);
    const refreshed = await http().post('/api/auth/refresh').send({ refreshToken: first.refreshToken }).expect(200);

    await http().post('/api/auth/refresh').send({ refreshToken: first.refreshToken }).expect(401);

    await http().get('/api/auth/profile').set('Authorization', `Bearer ${refreshed.body.accessToken}`).expect(401);
    await http().post('/api/auth/refresh').send({ refreshToken: refreshed.body.refreshToken }).expect(401);
  });

  it('ends the session on logout so the access token stops working', async () => {
    const email = await registerVerified();
    const tokens = await login(email);

    await http().post('/api/auth/logout').set('Authorization', `Bearer ${tokens.accessToken}`).expect(204);

    await http().get('/api/auth/profile').set('Authorization', `Bearer ${tokens.accessToken}`).expect(401);
    await http().post('/api/auth/refresh').send({ refreshToken: tokens.refreshToken }).expect(401);
  });

  it('refuses to change the email from the profile', async () => {
    const email = await registerVerified();
    const tokens = await login(email);

    await http()
      .patch('/api/profile')
      .set('Authorization', `Bearer ${tokens.accessToken}`)
      .send({ name: 'Alice', email: unique() })
      .expect(422);

    const response = await http()
      .patch('/api/profile')
      .set('Authorization', `Bearer ${tokens.accessToken}`)
      .send({ name: 'Alice B', email, phone: '+1 555 0100' })
      .expect(200);
    expect(response.body.name).toBe('Alice B');
    expect(response.body.phone).toBe('+1 555 0100');
  });

  it('changes the password and ends every session', async () => {
    const email = await registerVerified();
    const tokens = await login(email);

    await http()
      .post('/api/profile/password')
      .set('Authorization', `Bearer ${tokens.accessToken}`)
      .send({ currentPassword: 'not-the-password', newPassword: 'another-long-password' })
      .expect(422);

    await http()
      .post('/api/profile/password')
      .set('Authorization', `Bearer ${tokens.accessToken}`)
      .send({ currentPassword: PASSWORD, newPassword: 'another-long-password' })
      .expect(204);

    await http().get('/api/auth/profile').set('Authorization', `Bearer ${tokens.accessToken}`).expect(401);
    await http().post('/api/auth/login').send({ email, password: 'another-long-password' }).expect(200);
  });

  it('lets an admin ban a user and ends that user sessions', async () => {
    const adminEmail = await registerVerified();
    await ctx.db.user.update({ where: { email: adminEmail }, data: { role: UserRole.ADMIN } });
    const admin = await login(adminEmail);

    const victimEmail = await registerVerified();
    const victim = await login(victimEmail);
    const victimRecord = await ctx.db.user.findUniqueOrThrow({ where: { email: victimEmail } });

    await http().get('/api/admin/users').set('Authorization', `Bearer ${victim.accessToken}`).expect(403);

    await http()
      .post(`/api/admin/users/${victimRecord.id}/ban`)
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ banned: true })
      .expect(200);

    await http().get('/api/auth/profile').set('Authorization', `Bearer ${victim.accessToken}`).expect(401);
    await http().post('/api/auth/login').send({ email: victimEmail, password: PASSWORD }).expect(403);
  });

  it('forbids an admin from banning or demoting themself', async () => {
    const email = await registerVerified();
    await ctx.db.user.update({ where: { email }, data: { role: UserRole.ADMIN } });
    const admin = await login(email);
    const record = await ctx.db.user.findUniqueOrThrow({ where: { email } });

    await http()
      .post(`/api/admin/users/${record.id}/ban`)
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ banned: true })
      .expect(403);
    await http()
      .post(`/api/admin/users/${record.id}/role`)
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ role: 'USER' })
      .expect(403);
  });

  it('lists users with a total for admins', async () => {
    const email = await registerVerified();
    await ctx.db.user.update({ where: { email }, data: { role: UserRole.ADMIN } });
    const admin = await login(email);

    const response = await http()
      .get('/api/admin/users?page=1&perPage=5&search=example.test')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .expect(200);
    expect(Array.isArray(response.body.data)).toBe(true);
    expect(response.body.total).toBeGreaterThan(0);
  });
});
