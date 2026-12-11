import { AttributeType } from '@prisma/client';
import request from 'supertest';
import { createTestApp, TestContext } from '../helpers/app';

const run = `${Date.now()}`;
const code = (name: string): string => `t_${name}_${run}`;

describe('search', () => {
  let ctx: TestContext;
  let baseId: number;
  let rootId: number;
  let leafId: number;
  let otherId: number;
  const colorCode = code('color');
  const sizeCode = code('size');
  const http = () => request(ctx.app.getHttpServer());

  const product = async (
    name: string,
    categoryId: number,
    priceMinor: number,
    quantity: number,
    attributes: { code: string; value: string }[] = [],
  ): Promise<number> => {
    const created = await ctx.db.product.create({
      data: {
        categoryId,
        sku: `T-${run}-${name.replace(/\s/g, '')}`,
        slug: `t-${run}-${name.toLowerCase().replace(/\s/g, '-')}`,
        name,
        priceMinor,
        currency: 'USD',
        status: 'active',
        stock: { create: { quantity } },
      },
    });
    for (const entry of attributes) {
      const attribute = await ctx.db.attribute.findUniqueOrThrow({ where: { code: entry.code } });
      await ctx.db.productAttributeValue.create({ data: { productId: created.id, attributeId: attribute.id, valueString: entry.value } });
    }
    return created.id;
  };

  beforeAll(async () => {
    ctx = await createTestApp();
    const base = await ctx.db.category.create({ data: { name: 'Base', slug: `t-base-${run}` } });
    baseId = base.id;
    const root = await ctx.db.category.create({ data: { name: 'Computers', slug: `t-root-${run}`, parentId: base.id } });
    const leaf = await ctx.db.category.create({ data: { name: 'Laptops', slug: `t-leaf-${run}`, parentId: root.id } });
    const other = await ctx.db.category.create({ data: { name: 'Phones', slug: `t-other-${run}`, parentId: base.id } });
    rootId = root.id;
    leafId = leaf.id;
    otherId = other.id;
    await ctx.db.attribute.create({ data: { code: colorCode, name: 'Color', type: AttributeType.string } });
    await ctx.db.attribute.create({ data: { code: sizeCode, name: 'Size', type: AttributeType.string } });

    await product('Laptop Alpha', leafId, 100000, 5, [
      { code: colorCode, value: 'black' },
      { code: sizeCode, value: '13' },
    ]);
    await product('Laptop Beta', leafId, 150000, 0, [
      { code: colorCode, value: 'silver' },
      { code: sizeCode, value: '15' },
    ]);
    await product('Laptop Gamma', rootId, 250000, 2, [{ code: colorCode, value: 'black' }]);
    await product('Phone Delta', otherId, 80000, 9, [{ code: colorCode, value: 'black' }]);
    await product('Phone Epsilon', otherId, 90000, 1, [{ code: colorCode, value: 'blue' }]);
  });

  afterAll(async () => {
    await ctx.db.searchLog.deleteMany({ where: { query: { contains: run } } });
    await ctx.db.product.deleteMany({ where: { sku: { startsWith: `T-${run}` } } });
    await ctx.db.attribute.deleteMany({ where: { code: { endsWith: run } } });
    await ctx.db.category.deleteMany({ where: { slug: { endsWith: run } } });
    await ctx.app.close();
  });

  const search = (params: Record<string, string>) =>
    http()
      .get('/api/search')
      .query({
        ...(Object.keys(params).some((key) => key.startsWith('categoryIds')) ? {} : { 'categoryIds[]': String(baseId) }),
        ...params,
      });

  it('finds products by name and counts them', async () => {
    const response = await search({}).expect(200);
    expect(response.body.total).toBe(5);
    expect(response.body.data).toHaveLength(5);
  });

  it('tolerates a typo in the product name', async () => {
    const response = await http().get('/api/search').query({ q: 'Laptpo Alpha' }).expect(200);
    expect(response.body.data.map((item: { name: string }) => item.name)).toContain('Laptop Alpha');
  });

  it('matches the SKU and the numeric id', async () => {
    const bySku = await http()
      .get('/api/search')
      .query({ q: `T-${run}-PhoneDelta` })
      .expect(200);
    expect(bySku.body.total).toBe(1);
    expect(bySku.body.data[0].name).toBe('Phone Delta');

    const id = bySku.body.data[0].id;
    const byId = await http()
      .get('/api/search')
      .query({ q: String(id) })
      .expect(200);
    expect(byId.body.data.map((item: { id: number }) => item.id)).toContain(id);
  });

  it('filters by a category and all its subcategories', async () => {
    const response = await search({ 'categoryIds[]': String(rootId) }).expect(200);
    expect(response.body.total).toBe(3);
  });

  it('counts categories without their own filter and rolls counts up the tree', async () => {
    const response = await search({ 'categoryIds[]': String(leafId) }).expect(200);
    expect(response.body.total).toBe(2);

    const counts = Object.fromEntries(
      response.body.facets.categories.map((entry: { id: number; count: number }) => [entry.id, entry.count]),
    );
    expect(counts[leafId]).toBe(2);
    expect(counts[rootId]).toBe(3);
    expect(counts[otherId]).toBe(2);
    expect(counts[baseId]).toBe(5);
  });

  it('keeps the other values of an attribute visible when one is selected', async () => {
    const response = await search({ [`attr[${colorCode}][]`]: 'black' }).expect(200);
    expect(response.body.total).toBe(3);

    const color = response.body.facets.attributes.find((facet: { code: string }) => facet.code === colorCode);
    const values = Object.fromEntries(color.values.map((entry: { value: string; count: number }) => [entry.value, entry.count]));
    expect(values).toEqual({ black: 3, blue: 1, silver: 1 });

    const size = response.body.facets.attributes.find((facet: { code: string }) => facet.code === sizeCode);
    expect(Object.fromEntries(size.values.map((entry: { value: string; count: number }) => [entry.value, entry.count]))).toEqual({
      '13': 1,
    });
  });

  it('reports the price range without the price filter itself', async () => {
    const response = await search({ minPrice: '95000', maxPrice: '160000' }).expect(200);
    expect(response.body.total).toBe(2);
    expect(response.body.facets.price).toEqual({ min: 80000, max: 250000 });
  });

  it('filters by availability and counts what is in stock', async () => {
    const response = await search({ inStock: '1' }).expect(200);
    expect(response.body.total).toBe(4);
    expect(response.body.facets.inStock).toBe(4);
  });

  it('sorts by price and by name', async () => {
    const asc = await search({ sort: 'price_asc' }).expect(200);
    expect(asc.body.data.map((item: { priceMinor: number }) => item.priceMinor)).toEqual([80000, 90000, 100000, 150000, 250000]);

    const desc = await search({ sort: 'price_desc' }).expect(200);
    expect(desc.body.data[0].priceMinor).toBe(250000);

    const byName = await search({ sort: 'name' }).expect(200);
    expect(byName.body.data[0].name).toBe('Laptop Alpha');
  });

  it('pages the results', async () => {
    const response = await search({ perPage: '2', page: '2', sort: 'price_asc' }).expect(200);
    expect(response.body.total).toBe(5);
    expect(response.body.data.map((item: { priceMinor: number }) => item.priceMinor)).toEqual([100000, 150000]);
  });

  it('hides drafts and deleted products', async () => {
    const draft = await ctx.db.product.findFirstOrThrow({ where: { sku: `T-${run}-PhoneEpsilon` } });
    await ctx.db.product.update({ where: { id: draft.id }, data: { status: 'draft' } });
    const response = await search({}).expect(200);
    expect(response.body.total).toBe(4);
    await ctx.db.product.update({ where: { id: draft.id }, data: { status: 'active' } });
  });

  it('answers validation errors with the field map', async () => {
    const response = await http().get('/api/search').query({ sort: 'nonsense', minPrice: 'abc', perPage: '1000' }).expect(422);
    expect(Object.keys(response.body.errors)).toEqual(expect.arrayContaining(['sort', 'minPrice', 'perPage']));
  });

  it('records searches for analytics', async () => {
    const before = await ctx.db.searchLog.count({ where: { query: `Phone ${run}` } });
    await http()
      .get('/api/search')
      .query({ q: `Phone ${run}` })
      .expect(200);
    expect(await ctx.db.searchLog.count({ where: { query: `Phone ${run}` } })).toBe(before + 1);
  });
});
