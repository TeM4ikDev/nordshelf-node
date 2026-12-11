import { PrismaPg } from '@prisma/adapter-pg';
import { AttributeType, OrderStage, OrderStatus, PrismaClient, ProductStatus, RefundStatus, UserRole } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { config } from 'dotenv';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

config({ path: ['.env'], quiet: true });

const SOURCE_URL = 'https://dummyjson.com/products?limit=0';
const SOURCE_FILE = join(__dirname, 'seed-data', 'products.source.json');
const BCRYPT_COST = 10;
const MINOR_UNITS = 100;
const CURRENCY = 'USD';
const HOUSE_BRAND = 'Nordshelf Basics';
const MAX_SLUG_LENGTH = 120;
const MILLISECONDS_IN_DAY = 86_400_000;
const MILLISECONDS_IN_HOUR = 3_600_000;
const HISTORY_DAYS_AGO = [90, 62, 38, 19, 7];
const DEMO_ORDERS = 70;
const DEMO_SEARCHES = 220;

interface SourceProduct {
  id: number;
  title: string;
  description: string;
  category: string;
  price: number;
  stock: number;
  brand?: string;
  sku?: string;
  weight: number;
  warrantyInformation: string;
  shippingInformation: string;
  returnPolicy: string;
  images: string[];
  thumbnail?: string;
}

interface Department {
  slug: string;
  name: string;
  categories: string[];
}

interface SeededAttribute {
  id: number;
  options: Map<string, number>;
}

type SeededAttributes = Map<string, SeededAttribute>;

const DEPARTMENTS: Department[] = [
  { slug: 'electronics', name: 'Electronics', categories: ['laptops', 'smartphones', 'tablets', 'mobile-accessories'] },
  {
    slug: 'fashion',
    name: 'Fashion',
    categories: ['mens-shirts', 'mens-shoes', 'womens-bags', 'womens-dresses', 'womens-shoes', 'tops', 'sunglasses', 'womens-jewellery'],
  },
  { slug: 'watches', name: 'Watches', categories: ['mens-watches', 'womens-watches'] },
  { slug: 'beauty-care', name: 'Beauty & Care', categories: ['beauty', 'fragrances', 'skin-care'] },
  { slug: 'home-kitchen', name: 'Home & Kitchen', categories: ['furniture', 'home-decoration', 'kitchen-accessories'] },
  { slug: 'sports-vehicles', name: 'Sports & Vehicles', categories: ['sports-accessories', 'vehicle', 'motorcycle'] },
];

const ATTRIBUTES = [
  { code: 'brand', name: 'Brand', type: AttributeType.enum },
  { code: 'warranty', name: 'Warranty', type: AttributeType.enum },
  { code: 'shipping', name: 'Shipping', type: AttributeType.enum },
  { code: 'returns', name: 'Returns', type: AttributeType.enum },
  { code: 'weight_kg', name: 'Weight (kg)', type: AttributeType.number },
] as const;

const OBSOLETE_ATTRIBUTES = ['rating'];

const DEMO_CUSTOMERS = [
  { name: 'Alice Demo', email: 'alice@nordshelf.local' },
  { name: 'Bob Demo', email: 'bob@nordshelf.local' },
  { name: 'Carol Demo', email: 'carol@nordshelf.local' },
];

const DEMO_QUERIES = [
  'laptop',
  'phone',
  'watch',
  'dress',
  'shoes',
  'perfume',
  'desk lamp',
  'zebra lamp',
  'unicorn saddle',
  'kettle',
  'sunglasses',
  'tablet',
  'bike helmet',
  'mascara',
];
const EMPTY_RESULT_QUERIES = new Set(['zebra lamp', 'unicorn saddle']);

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
const flags = new Set(process.argv.slice(2));

const random = (seed: number): (() => number) => {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4_294_967_296;
  };
};

const slugify = (text: string): string =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, MAX_SLUG_LENGTH);

const titleCase = (slug: string): string =>
  slug
    .split('-')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');

const mimeOf = (url: string): string => {
  const extension = url.split('?')[0].split('.').pop()?.toLowerCase();
  if (extension === 'png') {
    return 'image/png';
  }
  return extension === 'jpg' || extension === 'jpeg' ? 'image/jpeg' : 'image/webp';
};

const loadProducts = (): SourceProduct[] => (JSON.parse(readFileSync(SOURCE_FILE, 'utf-8')) as { products: SourceProduct[] }).products;

const fetchSource = async (): Promise<void> => {
  const response = await fetch(SOURCE_URL);
  if (!response.ok) {
    throw new Error(`The product source answered ${response.status}`);
  }
  writeFileSync(SOURCE_FILE, `${JSON.stringify(await response.json())}\n`);
  console.log('The product source file was refreshed.');
};

const seedAdmin = async (): Promise<void> => {
  const email = process.env.ADMIN_EMAIL?.toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (!email || !password) {
    throw new Error('ADMIN_EMAIL and ADMIN_PASSWORD are required');
  }
  const passwordHash = await bcrypt.hash(password, BCRYPT_COST);
  await prisma.user.upsert({
    where: { email },
    create: { name: 'Administrator', email, passwordHash, role: UserRole.ADMIN, emailVerifiedAt: new Date() },
    update: {
      role: UserRole.ADMIN,
      banned: false,
      deletedAt: null,
      emailVerifiedAt: new Date(),
      ...(flags.has('--reset-admin') ? { passwordHash } : {}),
    },
  });
};

const seedCategories = async (products: SourceProduct[]): Promise<Map<string, number>> => {
  const ids = new Map<string, number>();
  const parentOf = new Map<string, string>(DEPARTMENTS.flatMap((department) => department.categories.map((slug) => [slug, department.slug] as const)));

  for (const [position, department] of DEPARTMENTS.entries()) {
    const created = await prisma.category.upsert({
      where: { slug: department.slug },
      create: { slug: department.slug, name: department.name, position },
      update: { name: department.name, position, parentId: null },
    });
    ids.set(department.slug, created.id);
  }

  const slugs = [...new Set(products.map((product) => product.category))].sort();
  for (const [position, slug] of slugs.entries()) {
    const parent = parentOf.get(slug);
    const parentId = parent ? (ids.get(parent) ?? null) : null;
    const created = await prisma.category.upsert({
      where: { slug },
      create: { slug, name: titleCase(slug), position, parentId },
      update: { name: titleCase(slug), position, parentId },
    });
    ids.set(slug, created.id);
  }
  return ids;
};

const seedAttributes = async (products: SourceProduct[], categoryIds: Map<string, number>): Promise<SeededAttributes> => {
  await prisma.attribute.deleteMany({ where: { code: { in: OBSOLETE_ATTRIBUTES } } });

  const optionValues = new Map<string, Set<string>>([
    ['brand', new Set([HOUSE_BRAND, ...products.flatMap((product) => (product.brand ? [product.brand] : []))])],
    ['warranty', new Set(products.map((product) => product.warrantyInformation))],
    ['shipping', new Set(products.map((product) => product.shippingInformation))],
    ['returns', new Set(products.map((product) => product.returnPolicy))],
  ]);

  const attributes: SeededAttributes = new Map();
  for (const [attributePosition, definition] of ATTRIBUTES.entries()) {
    const attribute = await prisma.attribute.upsert({
      where: { code: definition.code },
      create: { code: definition.code, name: definition.name, type: definition.type },
      update: { name: definition.name },
    });

    const options = new Map<string, number>();
    for (const [position, value] of [...(optionValues.get(definition.code) ?? [])].sort().entries()) {
      const option = await prisma.attributeOption.upsert({
        where: { attributeId_value: { attributeId: attribute.id, value } },
        create: { attributeId: attribute.id, value, position },
        update: {},
      });
      options.set(value, option.id);
    }
    attributes.set(definition.code, { id: attribute.id, options });

    for (const categoryId of categoryIds.values()) {
      await prisma.categoryAttribute.upsert({
        where: { categoryId_attributeId: { categoryId, attributeId: attribute.id } },
        create: { categoryId, attributeId: attribute.id, position: attributePosition },
        update: {},
      });
    }
  }
  return attributes;
};

const attributeRows = (product: SourceProduct, attributes: SeededAttributes) => {
  const option = (code: string, value: string) => {
    const attribute = attributes.get(code) as SeededAttribute;
    return { attributeId: attribute.id, optionId: attribute.options.get(value) as number };
  };
  const number = (code: string, value: number) => ({ attributeId: (attributes.get(code) as SeededAttribute).id, valueNumber: value });
  return [
    option('brand', product.brand ?? HOUSE_BRAND),
    option('warranty', product.warrantyInformation),
    option('shipping', product.shippingInformation),
    option('returns', product.returnPolicy),
    number('weight_kg', product.weight),
  ];
};

const priceHistory = (productId: number, currentMinor: number): { priceMinor: number; daysAgo: number }[] => {
  const next = random(productId);
  return HISTORY_DAYS_AGO.map((daysAgo) => ({
    daysAgo,
    priceMinor: Math.max(1, Math.round(currentMinor * (1 + (next() - 0.35) * 0.25))),
  }));
};

const seedProducts = async (
  products: SourceProduct[],
  categoryIds: Map<string, number>,
  attributes: SeededAttributes,
): Promise<{ created: number; enriched: number }> => {
  let created = 0;
  let enriched = 0;
  const now = Date.now();

  for (const source of products) {
    const slug = `${slugify(source.title)}-${source.id}`;
    const priceMinor = Math.round(source.price * MINOR_UNITS);
    const images = source.images.length > 0 ? source.images : source.thumbnail ? [source.thumbnail] : [];
    const existing = await prisma.product.findUnique({ where: { slug }, select: { id: true, priceMinor: true } });

    const product =
      existing ??
      (await prisma.product.create({
        data: {
          categoryId: categoryIds.get(source.category) as number,
          sku: source.sku ?? `DJ-${source.id}`,
          slug,
          name: source.title,
          description: source.description,
          priceMinor,
          currency: CURRENCY,
          status: ProductStatus.active,
          stock: { create: { quantity: source.stock } },
          priceHistory: { create: { priceMinor } },
          images: { create: images.map((url, position) => ({ url, originalName: url.split('/').pop() ?? 'image', mime: mimeOf(url), sizeBytes: 0, position })) },
        },
        select: { id: true, priceMinor: true },
      }));
    created += existing ? 0 : 1;

    const addedValues = await prisma.productAttributeValue.createMany({
      data: attributeRows(source, attributes).map((row) => ({ productId: product.id, ...row })),
      skipDuplicates: true,
    });

    let changed = addedValues.count > 0;
    if ((await prisma.productPriceHistory.count({ where: { productId: product.id } })) <= 1) {
      await prisma.productPriceHistory.createMany({
        data: priceHistory(source.id, product.priceMinor).map((point) => ({
          productId: product.id,
          priceMinor: point.priceMinor,
          recordedAt: new Date(now - point.daysAgo * MILLISECONDS_IN_DAY),
        })),
      });
      changed = true;
    }
    enriched += changed && existing ? 1 : 0;
  }
  return { created, enriched };
};

const seedDemo = async (): Promise<string> => {
  const passwordHash = await bcrypt.hash(process.env.ADMIN_PASSWORD as string, BCRYPT_COST);
  const customers = [];
  for (const customer of DEMO_CUSTOMERS) {
    customers.push(await prisma.user.upsert({ where: { email: customer.email }, create: { ...customer, passwordHash, emailVerifiedAt: new Date() }, update: {} }));
  }

  if ((await prisma.order.count({ where: { idempotencyKey: { startsWith: 'seed-' } } })) > 0) {
    return 'Demo orders already exist.';
  }

  const stocked = await prisma.product.findMany({
    where: { status: ProductStatus.active, stock: { quantity: { gt: 25 } } },
    select: { id: true, name: true, priceMinor: true },
  });
  const next = random(2026);
  const pick = <T>(items: T[]): T => items[Math.floor(next() * items.length)];
  const now = Date.now();

  for (let index = 0; index < DEMO_ORDERS; index += 1) {
    const customer = pick(customers);
    const items = [...new Set(Array.from({ length: 1 + Math.floor(next() * 3) }, () => pick(stocked)))];
    const quantities = items.map(() => 1 + Math.floor(next() * 2));
    const totalMinor = items.reduce((sum, item, position) => sum + item.priceMinor * quantities[position], 0);
    const placedAt = now - Math.floor(next() * 58 * MILLISECONDS_IN_DAY) - 2 * MILLISECONDS_IN_DAY;
    const roll = next();
    const at = (hours: number): Date => new Date(placedAt + hours * MILLISECONDS_IN_HOUR);

    const history: { stage: OrderStage; status: OrderStatus; at: Date }[] = [{ stage: OrderStage.placed, status: OrderStatus.payment_pending, at: at(0) }];
    let status: OrderStatus = OrderStatus.completed;
    let stage: OrderStage = OrderStage.delivered;
    let refundStatus: RefundStatus | null = null;
    let refundedAt: Date | null = null;
    let sold = true;

    if (roll < 0.1) {
      status = OrderStatus.cancelled;
      stage = OrderStage.cancelled;
      sold = false;
      history.push({ stage, status, at: at(1) });
    } else if (roll < 0.18) {
      status = OrderStatus.payment_failed;
      stage = OrderStage.payment_failed;
      sold = false;
      history.push({ stage, status, at: at(1) });
    } else {
      history.push({ stage: OrderStage.paid, status: OrderStatus.confirmed, at: at(1) });
      if (roll < 0.28) {
        status = OrderStatus.cancelled;
        stage = OrderStage.cancelled;
        refundStatus = RefundStatus.refunded;
        refundedAt = at(30);
        history.push({ stage, status, at: at(29) });
      } else if (roll < 0.4) {
        status = OrderStatus.confirmed;
        stage = OrderStage.packing;
        history.push({ stage, status, at: at(6) });
      } else {
        history.push({ stage: OrderStage.packing, status: OrderStatus.confirmed, at: at(6) });
        history.push({ stage: OrderStage.shipped, status: OrderStatus.shipped, at: at(20) });
        history.push({ stage: OrderStage.in_transit, status: OrderStatus.shipped, at: at(44) });
        history.push({ stage: OrderStage.out_for_delivery, status: OrderStatus.shipped, at: at(66) });
        history.push({ stage: OrderStage.delivered, status: OrderStatus.completed, at: at(72 + Math.floor(next() * 24)) });
      }
    }

    await prisma.order.create({
      data: {
        userId: customer.id,
        userEmail: customer.email,
        status,
        stage,
        totalMinor,
        currency: CURRENCY,
        idempotencyKey: `seed-${index}`,
        trackingNumber: history.some((entry) => entry.stage === OrderStage.shipped) ? `NS-${String(100_000_000_000 + index * 7919)}` : null,
        refundStatus,
        refundedAt,
        createdAt: at(0),
        items: { create: items.map((item, position) => ({ productId: item.id, name: item.name, priceMinor: item.priceMinor, quantity: quantities[position] })) },
        history: { create: history.map((entry) => ({ stage: entry.stage, status: entry.status, createdAt: entry.at })) },
      },
    });

    if (sold && !refundStatus) {
      for (const [position, item] of items.entries()) {
        await prisma.stock.update({ where: { productId: item.id }, data: { quantity: { decrement: quantities[position] } } });
      }
    }
  }

  const searches = Array.from({ length: DEMO_SEARCHES }, (_, index) => {
    const query = pick(DEMO_QUERIES);
    return {
      query,
      filtered: next() < 0.2,
      results: EMPTY_RESULT_QUERIES.has(query) ? 0 : 1 + Math.floor(next() * 12),
      createdAt: new Date(now - Math.floor(next() * 40 * MILLISECONDS_IN_DAY) - index),
    };
  });
  await prisma.searchLog.createMany({ data: searches });

  return `Demo data ready: ${DEMO_ORDERS} orders, ${searches.length} searches, ${customers.length} customers (their password is ADMIN_PASSWORD).`;
};

const main = async (): Promise<void> => {
  if (process.env.NODE_ENV === 'production' && !flags.has('--force')) {
    throw new Error('Refusing to seed a production database without --force');
  }
  if (flags.has('--fetch')) {
    await fetchSource();
  }

  const products = loadProducts();
  await seedAdmin();
  const categoryIds = await seedCategories(products);
  const attributes = await seedAttributes(products, categoryIds);
  const result = await seedProducts(products, categoryIds, attributes);
  console.log(`Catalog ready: ${categoryIds.size} categories, ${result.created} products added, ${result.enriched} enriched.`);

  if (flags.has('--demo')) {
    console.log(await seedDemo());
  }
};

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
