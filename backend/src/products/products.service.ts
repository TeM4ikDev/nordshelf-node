import { InjectTransaction, Transactional } from '@nestjs-cls/transactional';
import { Injectable } from '@nestjs/common';
import { Prisma, ProductStatus } from '@prisma/client';
import { CategoriesService } from '@/categories/categories.service';
import { Tx } from '@/prisma/transaction';
import { AttributeValueResolver } from './attribute-value.resolver';
import { AttributeValue, ProductEntity, ResolvedAttributeValue } from './entities/product.entities';
import { ProductNotFoundException, ProductSkuTakenException, ProductSlugTakenException } from './exceptions/product.exceptions';

const INCLUDE = {
  images: { orderBy: [{ position: 'asc' as const }, { id: 'asc' as const }] },
  attributes: { include: { attribute: true, option: true } },
};

type ProductRow = Prisma.ProductGetPayload<{ include: typeof INCLUDE }>;

const NUMERIC_ID = /^\d+$/;

export interface CreateProductInput {
  categoryId: number;
  sku: string;
  slug: string;
  name: string;
  description: string | null;
  priceMinor: number;
  currency: string;
  attributeValues: Record<string, unknown>;
}

export interface UpdateProductInput {
  name: string;
  description: string | null | undefined;
  priceMinor: number;
  status: ProductStatus;
  attributeValues: Record<string, unknown> | null;
}

export interface ProductListQuery {
  categoryIds: number[] | null;
  status: ProductStatus | null;
  search: string | null;
  page: number;
  perPage: number;
  publicOnly: boolean;
}

@Injectable()
export class ProductsService {
  constructor(
    @InjectTransaction() private readonly db: Tx,
    private readonly categories: CategoriesService,
    private readonly resolver: AttributeValueResolver,
  ) {}

  async findById(id: number): Promise<ProductEntity | null> {
    const row = await this.db.product.findFirst({ where: { id, deletedAt: null }, include: INCLUDE });
    return row ? this.toEntity(row) : null;
  }

  async getById(id: number): Promise<ProductEntity> {
    const product = await this.findById(id);
    if (!product) {
      throw new ProductNotFoundException();
    }
    return product;
  }

  async findForAdmin(idOrSlug: string): Promise<ProductEntity> {
    return this.requireByIdOrSlug(idOrSlug, false);
  }

  async findPublic(idOrSlug: string): Promise<ProductEntity> {
    return this.requireByIdOrSlug(idOrSlug, true);
  }

  async list(query: ProductListQuery): Promise<{ items: ProductEntity[]; total: number }> {
    const where = this.listFilter(query);
    const [rows, total] = await Promise.all([
      this.db.product.findMany({
        where,
        include: INCLUDE,
        orderBy: { id: 'asc' },
        skip: (query.page - 1) * query.perPage,
        take: query.perPage,
      }),
      this.db.product.count({ where }),
    ]);
    return { items: rows.map((row) => this.toEntity(row)), total };
  }

  async listForAdmin(query: {
    categoryId: number | null;
    status: ProductStatus | null;
    search: string | null;
    page: number;
    perPage: number;
  }) {
    return this.list({
      categoryIds: query.categoryId === null ? null : await this.categories.subtreeIds(query.categoryId),
      status: query.status,
      search: query.search,
      page: query.page,
      perPage: query.perPage,
      publicOnly: false,
    });
  }

  async listPublic(categoryIds: number[] | null, page: number, perPage: number) {
    return this.list({ categoryIds, status: null, search: null, page, perPage, publicOnly: true });
  }

  @Transactional()
  async create(input: CreateProductInput): Promise<ProductEntity> {
    await this.categories.getById(input.categoryId);
    if ((await this.db.product.count({ where: { sku: input.sku } })) > 0) {
      throw new ProductSkuTakenException(input.sku);
    }
    if ((await this.db.product.count({ where: { slug: input.slug } })) > 0) {
      throw new ProductSlugTakenException(input.slug);
    }

    const values = this.resolver.resolve(await this.categories.listAttributes(input.categoryId), input.attributeValues);
    const row = await this.db.product.create({
      data: {
        categoryId: input.categoryId,
        sku: input.sku,
        slug: input.slug,
        name: input.name,
        description: input.description,
        priceMinor: input.priceMinor,
        currency: input.currency,
        attributes: { create: values.map((value) => this.valueData(value)) },
        stock: { create: { quantity: 0 } },
        priceHistory: { create: { priceMinor: input.priceMinor } },
      },
      include: INCLUDE,
    });
    return this.toEntity(row);
  }

  @Transactional()
  async update(id: number, input: UpdateProductInput): Promise<ProductEntity> {
    const current = await this.getById(id);
    const values =
      input.attributeValues === null
        ? null
        : this.resolver.resolve(await this.categories.listAttributes(current.categoryId), input.attributeValues);

    if (values !== null) {
      await this.db.productAttributeValue.deleteMany({ where: { productId: id } });
    }
    const row = await this.db.product.update({
      where: { id },
      data: {
        name: input.name,
        priceMinor: input.priceMinor,
        status: input.status,
        ...(input.description === undefined ? {} : { description: input.description }),
        ...(values === null ? {} : { attributes: { create: values.map((value) => this.valueData(value)) } }),
        ...(input.priceMinor === current.priceMinor ? {} : { priceHistory: { create: { priceMinor: input.priceMinor } } }),
      },
      include: INCLUDE,
    });
    return this.toEntity(row);
  }

  async setPriceColumn(id: number, priceMinor: number): Promise<ProductEntity> {
    return this.toEntity(await this.db.product.update({ where: { id }, data: { priceMinor }, include: INCLUDE }));
  }

  async delete(id: number): Promise<void> {
    await this.getById(id);
    await this.db.product.update({ where: { id }, data: { deletedAt: new Date() } });
  }

  private async requireByIdOrSlug(idOrSlug: string, publicOnly: boolean): Promise<ProductEntity> {
    const row = await this.db.product.findFirst({
      where: {
        deletedAt: null,
        ...(publicOnly ? { status: ProductStatus.active } : {}),
        OR: [{ slug: idOrSlug }, ...(NUMERIC_ID.test(idOrSlug) ? [{ id: Number(idOrSlug) }] : [])],
      },
      include: INCLUDE,
    });
    if (!row) {
      throw new ProductNotFoundException();
    }
    return this.toEntity(row);
  }

  private listFilter(query: ProductListQuery): Prisma.ProductWhereInput {
    const search = query.search?.trim();
    return {
      deletedAt: null,
      ...(query.publicOnly ? { status: ProductStatus.active } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.categoryIds ? { categoryId: { in: query.categoryIds } } : {}),
      ...(search
        ? {
            OR: [
              { name: { contains: search, mode: 'insensitive' as const } },
              { sku: { contains: search, mode: 'insensitive' as const } },
              ...(NUMERIC_ID.test(search) ? [{ id: Number(search) }] : []),
            ],
          }
        : {}),
    };
  }

  private valueData(value: ResolvedAttributeValue): Prisma.ProductAttributeValueCreateWithoutProductInput {
    return {
      attribute: { connect: { id: value.attributeId } },
      valueString: value.valueString,
      valueNumber: value.valueNumber,
      valueBool: value.valueBool,
      ...(value.optionId === null ? {} : { option: { connect: { id: value.optionId } } }),
    };
  }

  private toEntity(row: ProductRow): ProductEntity {
    const attributes: Record<string, AttributeValue> = {};
    for (const entry of row.attributes) {
      const value =
        entry.option?.value ?? entry.valueString ?? (entry.valueNumber === null ? null : entry.valueNumber.toNumber()) ?? entry.valueBool;
      if (value !== null) {
        attributes[entry.attribute.code] = value;
      }
    }
    return {
      id: row.id,
      categoryId: row.categoryId,
      sku: row.sku,
      slug: row.slug,
      name: row.name,
      description: row.description,
      priceMinor: row.priceMinor,
      currency: row.currency,
      status: row.status,
      attributes,
      images: row.images.map((image) => image.url),
    };
  }
}
