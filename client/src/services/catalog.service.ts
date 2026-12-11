import { apiConfig } from "@/types/pagesConfig";
import type { ICategoryNode, IPriceHistory, IProductListFilter, IProductSummary } from "@/types/catalog";

type ListResponse<T> = { data: T[]; total: number };

class CatalogService {
    private instance = apiConfig.catalog.baseInstance;
    private lookups = new Map<number, Promise<IProductSummary | null>>();

    async getCategories(): Promise<ICategoryNode[]> {
        const { data } = await this.instance.get<ICategoryNode[]>(apiConfig.catalog.categories);
        return data;
    }

    async getProducts(filter: IProductListFilter = {}): Promise<ListResponse<IProductSummary>> {
        const { data } = await this.instance.get<ListResponse<IProductSummary>>(apiConfig.catalog.products, {
            params: { categoryIds: filter.categoryIds, page: filter.page, perPage: filter.perPage },
        });
        return data;
    }

    async getProduct(idOrSlug: string): Promise<IProductSummary> {
        const { data } = await this.instance.get<IProductSummary>(`${apiConfig.catalog.products}/${idOrSlug}`);
        return data;
    }

    async getPriceHistory(productId: number, days: number): Promise<IPriceHistory> {
        const { data } = await this.instance.get<IPriceHistory>(
            `${apiConfig.catalog.products}/${productId}/${apiConfig.catalog.priceHistory}`,
            { params: { days } },
        );
        return data;
    }

    findProduct(id: number): Promise<IProductSummary | null> {
        const cached = this.lookups.get(id);

        if (cached) return cached;

        const lookup = this.getProduct(String(id)).catch(() => {
            this.lookups.delete(id);

            return null;
        });
        this.lookups.set(id, lookup);

        return lookup;
    }
}

export const catalogService = new CatalogService();
