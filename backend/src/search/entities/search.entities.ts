export type SearchSort = 'relevance' | 'oldest' | 'newest' | 'price_asc' | 'price_desc' | 'name';

export const SEARCH_SORTS: readonly SearchSort[] = ['relevance', 'oldest', 'newest', 'price_asc', 'price_desc', 'name'];

export interface SearchRequest {
  query: string;
  categoryIds: number[];
  minPrice: number | null;
  maxPrice: number | null;
  inStock: boolean | null;
  attributes: Record<string, string[]>;
  sort: SearchSort | null;
  page: number;
  perPage: number;
}

export interface CategoryCount {
  id: number;
  parentId: number | null;
  name: string;
  count: number;
}

export interface AttributeFacet {
  code: string;
  name: string;
  values: { value: string; count: number }[];
}

export interface SearchFacets {
  categories: CategoryCount[];
  attributes: AttributeFacet[];
  price: { min: number; max: number } | null;
  inStock: number;
}
