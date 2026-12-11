import type { Schemas } from "./api";

export type ICategoryNode = Schemas["CategoryResponseDto"];
export type IProductSummary = Schemas["ProductResponseDto"];
export type IPricePoint = Schemas["PriceHistoryPointDto"];
export type IPriceHistory = Schemas["PriceHistoryResponseDto"];
export type ICatalogFacet = Schemas["AttributeFacetDto"];
export interface IPriceBounds {
    lower: number;
    upper: number;
}

export interface ICatalogFilters {
    categoryIds: number[];
    minPrice: string;
    maxPrice: string;
    inStock: boolean;
    search: string;
    sort: CatalogSort;
    attributes: Record<string, string[]>;
}

export type CatalogSort = "oldest" | "newest" | "price_asc" | "price_desc" | "name";

export interface IProductListFilter {
    categoryIds?: number[];
    page?: number;
    perPage?: number;
}

export interface IProductSearchFilter {
    categoryIds?: number[];
    minPrice?: number;
    maxPrice?: number;
    inStock?: boolean;
    attr?: Record<string, string[]>;
    search?: string;
    sort?: CatalogSort;
    page?: number;
    perPage?: number;
}
