import { InjectTransaction } from '@nestjs-cls/transactional';
import { Injectable, Logger } from '@nestjs/common';
import { Category } from '@prisma/client';
import { CategoriesService } from '@/categories/categories.service';
import { Tx } from '@/prisma/transaction';
import { ProductEntity } from '@/products/entities/product.entities';
import { ProductsService } from '@/products/products.service';
import { CategoryCount, SearchFacets, SearchRequest } from './entities/search.entities';
import { SearchSqlService } from './search-sql.service';

export interface SearchResult {
  items: ProductEntity[];
  total: number;
  facets: SearchFacets;
}

@Injectable()
export class SearchService {
  private readonly logger = new Logger(SearchService.name);

  constructor(
    @InjectTransaction() private readonly db: Tx,
    private readonly products: ProductsService,
    private readonly categories: CategoriesService,
    private readonly sql: SearchSqlService,
  ) {}

  async execute(request: SearchRequest): Promise<SearchResult> {
    const categories = await this.categories.findAll();
    const filters = this.sql.filters(request, [...this.scope(request.categoryIds, categories)]);

    const [page, categoryCounts, price, inStock, attributes] = await Promise.all([
      this.sql.page(request, filters),
      this.sql.categoryCounts(request, filters),
      this.sql.priceRange(request, filters),
      this.sql.inStockCount(request, filters),
      this.sql.attributeFacets(request, filters),
    ]);

    const items = (await Promise.all(page.ids.map(async (id) => this.products.findById(id)))).filter(
      (product): product is ProductEntity => product !== null,
    );

    await this.record(request, page.total);
    return { items, total: page.total, facets: { categories: this.rollUp(categoryCounts, categories), attributes, price, inStock } };
  }

  private scope(selected: number[], categories: Category[]): Set<number> {
    const seen = new Set<number>();
    const queue = [...selected];
    while (queue.length > 0) {
      const current = queue.shift() as number;
      if (seen.has(current)) {
        continue;
      }
      seen.add(current);
      for (const category of categories) {
        if (category.parentId === current) {
          queue.push(category.id);
        }
      }
    }
    return seen;
  }

  private rollUp(direct: { id: number; count: number }[], categories: Category[]): CategoryCount[] {
    const byId = new Map(categories.map((category) => [category.id, category]));
    const totals = new Map<number, number>();
    for (const row of direct) {
      const visited = new Set<number>();
      let current = byId.get(row.id);
      while (current && !visited.has(current.id)) {
        visited.add(current.id);
        totals.set(current.id, (totals.get(current.id) ?? 0) + row.count);
        current = current.parentId === null ? undefined : byId.get(current.parentId);
      }
    }
    return [...totals.entries()]
      .map(([id, count]) => {
        const category = byId.get(id) as Category;
        return { id, parentId: category.parentId, name: category.name, count };
      })
      .sort((a, b) => a.id - b.id);
  }

  private async record(request: SearchRequest, results: number): Promise<void> {
    const filtered =
      request.categoryIds.length > 0 ||
      request.minPrice !== null ||
      request.maxPrice !== null ||
      request.inStock !== null ||
      Object.keys(request.attributes).length > 0;
    if (request.query === '' && !filtered) {
      return;
    }
    try {
      await this.db.searchLog.create({ data: { query: request.query, filtered, results } });
    } catch (error) {
      this.logger.warn(`Could not record the search: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
}
