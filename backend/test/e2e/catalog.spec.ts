import { UserRole } from '@prisma/client';
import request from 'supertest';
import { createTestApp, createUser, TestContext } from '../helpers/app';

const tag = (): string => `${Date.now()}${Math.floor(Math.random() * 1e5)}`;

describe('catalog', () => {
  let ctx: TestContext;
  let admin: string;
  let customer: string;
  const http = () => request(ctx.app.getHttpServer());
  const asAdmin = () => ({ Authorization: `Bearer ${admin}` });

  beforeAll(async () => {
    ctx = await createTestApp();
    admin = (await createUser(ctx, UserRole.ADMIN)).accessToken;
    customer = (await createUser(ctx)).accessToken;
  });

  afterAll(async () => {
    await ctx.db.product.deleteMany({ where: { sku: { startsWith: 'T-' } } });
    await ctx.db.category.deleteMany({ where: { slug: { startsWith: 't-' } } });
    await ctx.db.attribute.deleteMany({ where: { code: { startsWith: 't_' } } });
    await ctx.db.user.deleteMany({ where: { email: { endsWith: '@example.test' } } });
    await ctx.app.close();
  });

  const createCategory = async (parentId: number | null = null): Promise<{ id: number; slug: string }> => {
    const slug = `t-${tag()}`;
    const response = await http().post('/api/catalog/admin/categories').set(asAdmin()).send({ name: 'Cat', slug, parentId }).expect(201);
    return { id: response.body.id, slug };
  };

  const createProduct = async (categoryId: number, extra: Record<string, unknown> = {}) => {
    const id = tag();
    const response = await http()
      .post('/api/catalog/admin/products')
      .set(asAdmin())
      .send({ categoryId, sku: `T-${id}`, slug: `t-${id}`, name: `Product ${id}`, priceMinor: 1000, currency: 'USD', ...extra })
      .expect(201);
    return response.body as { id: number; slug: string; sku: string };
  };

  it('keeps admin endpoints away from customers and anonymous users', async () => {
    await http().get('/api/catalog/admin/products').expect(401);
    await http()
      .get('/api/catalog/admin/products')
      .set({ Authorization: `Bearer ${customer}` })
      .expect(403);
  });

  it('builds a category tree and refuses cycles and duplicate slugs', async () => {
    const parent = await createCategory();
    const child = await createCategory(parent.id);

    const tree = await http().get('/api/catalog/categories').expect(200);
    const node = tree.body.find((entry: { id: number }) => entry.id === parent.id);
    expect(node.children.map((entry: { id: number }) => entry.id)).toContain(child.id);

    await http().post('/api/catalog/admin/categories').set(asAdmin()).send({ name: 'Dup', slug: parent.slug }).expect(409);
    await http()
      .patch(`/api/catalog/admin/categories/${parent.id}`)
      .set(asAdmin())
      .send({ name: 'Parent', slug: parent.slug, parentId: child.id })
      .expect(422);
  });

  it('creates enum attributes with options and assigns them to a category', async () => {
    const category = await createCategory();
    const code = `t_color_${tag()}`;
    const attribute = await http()
      .post('/api/catalog/admin/attributes')
      .set(asAdmin())
      .send({ code, name: 'Color', type: 'enum', options: ['red', 'blue'] })
      .expect(201);
    expect(attribute.body.options.map((option: { value: string }) => option.value)).toEqual(['red', 'blue']);

    await http()
      .post(`/api/catalog/admin/categories/${category.id}/attributes`)
      .set(asAdmin())
      .send({ attributeId: attribute.body.id, isRequired: true })
      .expect(204);

    const assigned = await http().get(`/api/catalog/admin/categories/${category.id}/attributes`).set(asAdmin()).expect(200);
    expect(assigned.body[0].code).toBe(code);
    expect(assigned.body[0].isRequired).toBe(true);
  });

  it('validates attribute values when creating a product', async () => {
    const category = await createCategory();
    const code = `t_size_${tag()}`;
    const attribute = await http()
      .post('/api/catalog/admin/attributes')
      .set(asAdmin())
      .send({ code, name: 'Size', type: 'enum', options: ['S', 'M'] })
      .expect(201);
    await http()
      .post(`/api/catalog/admin/categories/${category.id}/attributes`)
      .set(asAdmin())
      .send({ attributeId: attribute.body.id, isRequired: true })
      .expect(204);

    const id = tag();
    const base = { categoryId: category.id, sku: `T-${id}`, slug: `t-${id}`, name: 'Shirt', priceMinor: 500, currency: 'USD' };
    await http().post('/api/catalog/admin/products').set(asAdmin()).send(base).expect(422);
    await http()
      .post('/api/catalog/admin/products')
      .set(asAdmin())
      .send({ ...base, attributeValues: { [code]: 'XXL' } })
      .expect(422);

    const created = await http()
      .post('/api/catalog/admin/products')
      .set(asAdmin())
      .send({ ...base, attributeValues: { [code]: 'M' } })
      .expect(201);
    expect(created.body.attributes[code]).toBe('M');
  });

  it('refuses a duplicate sku and slug', async () => {
    const category = await createCategory();
    const product = await createProduct(category.id);
    const response = await http()
      .post('/api/catalog/admin/products')
      .set(asAdmin())
      .send({ categoryId: category.id, sku: product.sku, slug: `t-${tag()}`, name: 'Again', priceMinor: 1, currency: 'USD' });
    expect(response.status).toBe(409);
  });

  it('shows only active products to the public and hides drafts', async () => {
    const category = await createCategory();
    const product = await createProduct(category.id);

    await http().get(`/api/catalog/products/${product.slug}`).expect(404);

    await http()
      .patch(`/api/catalog/admin/products/${product.id}`)
      .set(asAdmin())
      .send({ name: 'Visible', priceMinor: 1000, status: 'active' })
      .expect(200);

    const bySlug = await http().get(`/api/catalog/products/${product.slug}`).expect(200);
    expect(bySlug.body.name).toBe('Visible');
    await http().get(`/api/catalog/products/${product.id}`).expect(200);

    const list = await http().get(`/api/catalog/products?categoryIds[]=${category.id}`).expect(200);
    expect(list.body.total).toBe(1);
  });

  it('records the price history and keeps the product price in sync', async () => {
    const category = await createCategory();
    const product = await createProduct(category.id);

    await http().put(`/api/catalog/admin/products/${product.id}/price`).set(asAdmin()).send({ priceMinor: 1500 }).expect(200);

    const history = await http().get(`/api/catalog/admin/products/${product.id}/price-history?days=30`).set(asAdmin()).expect(200);
    expect(history.body.points.map((point: { priceMinor: number }) => point.priceMinor)).toEqual([1000, 1500]);

    const newest = history.body.points[1];
    await http()
      .patch(`/api/catalog/admin/products/${product.id}/price-history/${newest.id}`)
      .set(asAdmin())
      .send({ priceMinor: 1700 })
      .expect(204);
    const shown = await http().get(`/api/catalog/admin/products/${product.id}`).set(asAdmin()).expect(200);
    expect(shown.body.priceMinor).toBe(1700);

    await http().delete(`/api/catalog/admin/products/${product.id}/price-history/${newest.id}`).set(asAdmin()).expect(204);
    const back = await http().get(`/api/catalog/admin/products/${product.id}`).set(asAdmin()).expect(200);
    expect(back.body.priceMinor).toBe(1000);

    const only = history.body.points[0];
    await http().delete(`/api/catalog/admin/products/${product.id}/price-history/${only.id}`).set(asAdmin()).expect(422);
  });

  it('sets stock and refuses a quantity below the reserved amount', async () => {
    const category = await createCategory();
    const product = await createProduct(category.id);

    const stock = await http().put(`/api/catalog/admin/products/${product.id}/stock`).set(asAdmin()).send({ quantity: 5 }).expect(200);
    expect(stock.body).toMatchObject({ quantity: 5, reserved: 0, available: 5 });

    await ctx.db.stock.update({ where: { productId: product.id }, data: { reserved: 3 } });
    await http().put(`/api/catalog/admin/products/${product.id}/stock`).set(asAdmin()).send({ quantity: 2 }).expect(422);
  });

  it('refuses to delete a category that still has products', async () => {
    const category = await createCategory();
    await createProduct(category.id);
    await http().delete(`/api/catalog/admin/categories/${category.id}`).set(asAdmin()).expect(409);
  });

  it('soft deletes a product', async () => {
    const category = await createCategory();
    const product = await createProduct(category.id);
    await http().delete(`/api/catalog/admin/products/${product.id}`).set(asAdmin()).expect(204);
    await http().get(`/api/catalog/admin/products/${product.id}`).set(asAdmin()).expect(404);
  });

  it('uploads and removes a product image', async () => {
    const category = await createCategory();
    const product = await createProduct(category.id);
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==', 'base64');

    const uploaded = await http()
      .post(`/api/catalog/admin/products/${product.id}/images`)
      .set(asAdmin())
      .attach('image', png, { filename: 'pixel.png', contentType: 'image/png' })
      .expect(201);
    expect(uploaded.body.url).toMatch(/^\/api\/uploads\/.+\.png$/);

    await http()
      .post(`/api/catalog/admin/products/${product.id}/images`)
      .set(asAdmin())
      .attach('image', Buffer.from('not an image'), { filename: 'x.txt', contentType: 'text/plain' })
      .expect(422);

    await http()
      .post(`/api/catalog/admin/products/${product.id}/images`)
      .set(asAdmin())
      .attach('image', Buffer.from('<script>alert(1)</script>'), { filename: 'fake.png', contentType: 'image/png' })
      .expect(422);

    await http().delete(`/api/catalog/admin/products/${product.id}/images/${uploaded.body.id}`).set(asAdmin()).expect(204);
    const list = await http().get(`/api/catalog/admin/products/${product.id}/images`).set(asAdmin()).expect(200);
    expect(list.body).toHaveLength(0);
  });
});
