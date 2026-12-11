import { InjectTransaction } from '@nestjs-cls/transactional';
import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { Tx } from '@/prisma/transaction';
import { AttributeFacet, SearchRequest, SearchSort } from './entities/search.entities';
import { naturalCompare } from '@/common/utils/natural-compare';

const TYPO_THRESHOLD = 0.45;
const NAME_PREFIX_WEIGHT = 3;
const NAME_CONTAINS_WEIGHT = 2;
const NUMERIC_ID = /^\d{1,9}$/;
const LIKE_SPECIALS = /[\\%_]/g;
const MAX_FACET_VALUES = 100;

const FILTER_CATEGORY = 'category';
const FILTER_PRICE = 'price';
const FILTER_STOCK = 'stock';
const ATTRIBUTE_PREFIX = 'attr:';

interface AttributeRow {
  code: string;
  name: string;
  value: string;
  count: number;
}

const attributeValue = (value: string, option: string): Prisma.Sql =>
  Prisma.sql`COALESCE(${Prisma.raw(option)}."value", ${Prisma.raw(value)}."valueString", trim_scale(${Prisma.raw(value)}."valueNumber")::text, ${Prisma.raw(value)}."valueBool"::text)`;

const FROM_PRODUCTS = Prisma.sql`FROM "Product" p LEFT JOIN "Stock" s ON s."productId" = p."id"`;
const IN_STOCK = Prisma.sql`COALESCE(s."quantity" - s."reserved", 0) > 0`;

@Injectable()
export class SearchSqlService {
  constructor(@InjectTransaction() private readonly db: Tx) {}

  filters(request: SearchRequest, categoryScope: number[]): Map<string, Prisma.Sql> {
    const filters = new Map<string, Prisma.Sql>();

    if (categoryScope.length > 0) {
      filters.set(FILTER_CATEGORY, Prisma.sql`p."categoryId" = ANY(${categoryScope}::int[])`);
    }
    if (request.minPrice !== null || request.maxPrice !== null) {
      const bounds: Prisma.Sql[] = [];
      if (request.minPrice !== null) {
        bounds.push(Prisma.sql`p."priceMinor" >= ${request.minPrice}`);
      }
      if (request.maxPrice !== null) {
        bounds.push(Prisma.sql`p."priceMinor" <= ${request.maxPrice}`);
      }
      filters.set(FILTER_PRICE, Prisma.join(bounds, ' AND '));
    }
    if (request.inStock !== null) {
      filters.set(FILTER_STOCK, Prisma.sql`(${IN_STOCK}) = ${request.inStock}`);
    }
    for (const [code, values] of Object.entries(request.attributes)) {
      filters.set(
        `${ATTRIBUTE_PREFIX}${code}`,
        Prisma.sql`EXISTS (
          SELECT 1 FROM "ProductAttributeValue" fv
          JOIN "Attribute" fa ON fa."id" = fv."attributeId"
          LEFT JOIN "AttributeOption" fo ON fo."id" = fv."optionId"
          WHERE fv."productId" = p."id" AND fa."code" = ${code} AND ${attributeValue('fv', 'fo')} = ANY(${values}::text[])
        )`,
      );
    }
    return filters;
  }

  async page(request: SearchRequest, filters: Map<string, Prisma.Sql>): Promise<{ ids: number[]; total: number }> {
    const where = this.where(request.query, filters, null);
    const [rows, totals] = await Promise.all([
      this.db.$queryRaw<{ id: number }[]>`
        SELECT p."id" ${FROM_PRODUCTS} WHERE ${where}
        ORDER BY ${this.order(request)}
        LIMIT ${request.perPage} OFFSET ${(request.page - 1) * request.perPage}`,
      this.db.$queryRaw<{ total: number }[]>`SELECT count(*)::int AS "total" ${FROM_PRODUCTS} WHERE ${where}`,
    ]);
    return { ids: rows.map((row) => row.id), total: totals[0].total };
  }

  async categoryCounts(request: SearchRequest, filters: Map<string, Prisma.Sql>): Promise<{ id: number; count: number }[]> {
    return this.db.$queryRaw<{ id: number; count: number }[]>`
      SELECT p."categoryId" AS "id", count(*)::int AS "count" ${FROM_PRODUCTS}
      WHERE ${this.where(request.query, filters, FILTER_CATEGORY)} GROUP BY p."categoryId"`;
  }

  async priceRange(request: SearchRequest, filters: Map<string, Prisma.Sql>): Promise<{ min: number; max: number } | null> {
    const rows = await this.db.$queryRaw<{ min: number | null; max: number | null }[]>`
      SELECT min(p."priceMinor")::int AS "min", max(p."priceMinor")::int AS "max" ${FROM_PRODUCTS}
      WHERE ${this.where(request.query, filters, FILTER_PRICE)}`;
    const range = rows[0];
    return range.min === null || range.max === null ? null : { min: range.min, max: range.max };
  }

  async inStockCount(request: SearchRequest, filters: Map<string, Prisma.Sql>): Promise<number> {
    const rows = await this.db.$queryRaw<{ total: number }[]>`
      SELECT count(*)::int AS "total" ${FROM_PRODUCTS}
      WHERE ${this.where(request.query, filters, FILTER_STOCK)} AND ${IN_STOCK}`;
    return rows[0].total;
  }

  async attributeFacets(request: SearchRequest, filters: Map<string, Prisma.Sql>): Promise<AttributeFacet[]> {
    const selected = Object.keys(request.attributes);
    const rows = await this.attributeRows(
      request.query,
      this.where(request.query, filters, null),
      selected.length > 0 ? Prisma.sql`AND a."code" <> ALL(${selected}::text[])` : Prisma.empty,
    );
    for (const code of selected) {
      rows.push(
        ...(await this.attributeRows(
          request.query,
          this.where(request.query, filters, `${ATTRIBUTE_PREFIX}${code}`),
          Prisma.sql`AND a."code" = ${code}`,
        )),
      );
    }

    const byCode = new Map<string, AttributeFacet>();
    for (const row of rows) {
      const facet = byCode.get(row.code) ?? { code: row.code, name: row.name, values: [] };
      facet.values.push({ value: row.value, count: row.count });
      byCode.set(row.code, facet);
    }
    return [...byCode.values()]
      .map((facet) => ({ ...facet, values: facet.values.sort((a, b) => naturalCompare(a.value, b.value)).slice(0, MAX_FACET_VALUES) }))
      .sort((a, b) => a.code.localeCompare(b.code));
  }

  private async attributeRows(_query: string, where: Prisma.Sql, codeFilter: Prisma.Sql): Promise<AttributeRow[]> {
    return this.db.$queryRaw<AttributeRow[]>`
      SELECT a."code" AS "code", a."name" AS "name", ${attributeValue('v', 'o')} AS "value", count(DISTINCT p."id")::int AS "count"
      ${FROM_PRODUCTS}
      JOIN "ProductAttributeValue" v ON v."productId" = p."id"
      JOIN "Attribute" a ON a."id" = v."attributeId"
      LEFT JOIN "AttributeOption" o ON o."id" = v."optionId"
      WHERE ${where} ${codeFilter} AND ${attributeValue('v', 'o')} IS NOT NULL
      GROUP BY a."code", a."name", ${attributeValue('v', 'o')}`;
  }

  private where(query: string, filters: Map<string, Prisma.Sql>, except: string | null): Prisma.Sql {
    const conditions: Prisma.Sql[] = [Prisma.sql`p."deletedAt" IS NULL`, Prisma.sql`p."status" = 'active'`];
    if (query !== '') {
      conditions.push(this.textMatch(query));
    }
    for (const [key, condition] of filters) {
      if (key !== except) {
        conditions.push(Prisma.sql`(${condition})`);
      }
    }
    return Prisma.join(conditions, ' AND ');
  }

  private textMatch(query: string): Prisma.Sql {
    const contains = `%${this.escape(query)}%`;
    const numericId = NUMERIC_ID.test(query) ? Number(query) : -1;
    return Prisma.sql`(
      p."name" ILIKE ${contains}
      OR p."sku" ILIKE ${contains}
      OR COALESCE(p."description", '') ILIKE ${contains}
      OR word_similarity(${query}, p."name") >= ${TYPO_THRESHOLD}
      OR p."id" = ${numericId}
    )`;
  }

  private order(request: SearchRequest): Prisma.Sql {
    const sort: SearchSort = request.sort ?? (request.query === '' ? 'oldest' : 'relevance');
    switch (sort) {
      case 'relevance':
        return Prisma.sql`${this.rank(request.query)} DESC, p."id" ASC`;
      case 'newest':
        return Prisma.sql`p."id" DESC`;
      case 'price_asc':
        return Prisma.sql`p."priceMinor" ASC, p."id" ASC`;
      case 'price_desc':
        return Prisma.sql`p."priceMinor" DESC, p."id" ASC`;
      case 'name':
        return Prisma.sql`lower(p."name") ASC, p."id" ASC`;
      default:
        return Prisma.sql`p."id" ASC`;
    }
  }

  private rank(query: string): Prisma.Sql {
    if (query === '') {
      return Prisma.sql`0`;
    }
    const escaped = this.escape(query);
    return Prisma.sql`(CASE WHEN p."name" ILIKE ${`${escaped}%`} THEN ${NAME_PREFIX_WEIGHT} WHEN p."name" ILIKE ${`%${escaped}%`} THEN ${NAME_CONTAINS_WEIGHT} ELSE 0 END + word_similarity(${query}, p."name"))`;
  }

  private escape(text: string): string {
    return text.replace(LIKE_SPECIALS, (character) => `\\${character}`);
  }
}
