import request from 'supertest';
import { buildOpenApiDocument } from '@/swagger';
import { createTestApp, TestContext } from '../helpers/app';

describe('openapi and hardening', () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  it('describes every route of the public API', () => {
    const document = buildOpenApiDocument(ctx.app);

    expect(Object.keys(document.paths)).toEqual(
      expect.arrayContaining(['/api/auth/login', '/api/orders', '/api/search', '/api/catalog/products', '/api/analytics/orders']),
    );
  });

  it('returns resources without a data envelope', async () => {
    const response = await request(ctx.app.getHttpServer()).get('/api/catalog/categories').expect(200);
    expect(Array.isArray(response.body)).toBe(true);
  });
});
