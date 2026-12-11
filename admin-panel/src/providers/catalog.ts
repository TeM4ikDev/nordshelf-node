import type { BaseRecord, CrudFilters, DataProvider } from "@refinedev/core";
import { API_URL } from "./constants";
import { HttpError, request, uploadFile } from "./http";
import type { IAttribute, IAttributeFacet, ICategory, ICategoryAttribute, IPriceHistory, IProduct, IProductImage, IStock } from "../types/catalog";

type ListResponse<TData> = { data: TData[]; total: number };

const RESOURCE_PATH: Record<string, string> = {
  categories: "catalog/admin/categories",
  attributes: "catalog/admin/attributes",
  products: "catalog/admin/products",
};

const flattenCategories = (nodes: ICategory[]): ICategory[] =>
  nodes.flatMap((node) => [node, ...flattenCategories(node.children ?? [])]);

const filterValue = (filters: CrudFilters | undefined, field: string) => {
  const match = filters?.find((filter) => "field" in filter && filter.field === field);

  return match && "value" in match ? (match.value as string | number) : undefined;
};

export const catalogDataProvider: DataProvider = {
  getApiUrl: () => API_URL,

  getList: async <TData extends BaseRecord = BaseRecord>({
    resource,
    pagination,
    filters,
  }: Parameters<NonNullable<DataProvider["getList"]>>[0]) => {
    const path = RESOURCE_PATH[resource];

    if (resource === "categories") {
      const tree = await request<ICategory[]>(path, );

      return { data: tree as unknown as TData[], total: flattenCategories(tree).length };
    }

    if (resource === "attributes") {
      const rows = await request<IAttribute[]>(path, );

      return { data: rows as unknown as TData[], total: rows.length };
    }

    return request<ListResponse<TData>>(path, {
      query: {
        page: pagination?.currentPage ?? 1,
        perPage: pagination?.pageSize ?? 20,
        categoryId: filterValue(filters, "categoryId"),
        status: filterValue(filters, "status"),
        search: filterValue(filters, "search"),
      },
    });
  },

  getOne: async <TData extends BaseRecord = BaseRecord>({
    resource,
    id,
  }: Parameters<NonNullable<DataProvider["getOne"]>>[0]) => {
    if (resource === "categories") {
      const tree = await request<ICategory[]>(RESOURCE_PATH.categories, );
      const record = flattenCategories(tree).find((node) => String(node.id) === String(id));

      if (!record) {
        throw new HttpError("Category not found", 404);
      }

      return { data: record as unknown as TData };
    }

    if (resource === "attributes") {
      const rows = await request<IAttribute[]>(RESOURCE_PATH.attributes, );
      const record = rows.find((row) => String(row.id) === String(id));

      if (!record) {
        throw new HttpError("attributes not found", 404);
      }

      return { data: record as unknown as TData };
    }

    return { data: await request<TData>(`${RESOURCE_PATH.products}/${id}`, ) };
  },

  create: async <TData extends BaseRecord = BaseRecord>({
    resource,
    variables,
  }: Parameters<NonNullable<DataProvider["create"]>>[0]) => {
    const created = await request<TData>(RESOURCE_PATH[resource], {
      method: "POST",
      body: variables,
    });

    return { data: created };
  },

  update: async <TData extends BaseRecord = BaseRecord>({
    resource,
    id,
    variables,
  }: Parameters<NonNullable<DataProvider["update"]>>[0]) => {
    const updated = await request<TData>(`${RESOURCE_PATH[resource]}/${id}`, {
      method: "PATCH",
      body: variables,
    });

    return { data: updated };
  },

  deleteOne: async <TData extends BaseRecord = BaseRecord>({
    resource,
    id,
  }: Parameters<NonNullable<DataProvider["deleteOne"]>>[0]) => {
    await request(`${RESOURCE_PATH[resource]}/${id}`, { method: "DELETE" });

    return { data: { id } as unknown as TData };
  },
};

export const getCategoryAttributes = (categoryId: number) =>
  request<ICategoryAttribute[]>(`catalog/admin/categories/${categoryId}/attributes`, {
  });

export const assignAttributeToCategory = (
  categoryId: number,
  attributeId: number,
  isRequired: boolean,
  position = 0,
) =>
  request<null>(`catalog/admin/categories/${categoryId}/attributes`, {
    method: "POST",
    body: { attributeId, isRequired, position },
  });

export const getAttributeSuggestions = async (categoryId: number): Promise<Record<string, string[]>> => {
  const facets = await request<IAttributeFacet[]>(`catalog/admin/categories/${categoryId}/attribute-values`, {
  });

  return Object.fromEntries(facets.map((facet) => [facet.code, facet.values.map((entry) => entry.value)]));
};

export const getProductStock = (productId: number | string) =>
  request<IStock>(`catalog/admin/products/${productId}/stock`);

export const setProductStock = (productId: number | string, quantity: number) =>
  request<IStock>(`catalog/admin/products/${productId}/stock`, {
    method: "PUT",
    body: { quantity },
  });

export const getProductPriceHistory = (productId: number | string, days: number) =>
  request<IPriceHistory>(`catalog/admin/products/${productId}/price-history`, { query: { days } });

export const setProductPrice = (productId: number | string, priceMinor: number) =>
  request<IProduct>(`catalog/admin/products/${productId}/price`, {
    method: "PUT",
    body: { priceMinor },
  });

export const editProductPricePoint = (productId: number | string, pointId: number, priceMinor: number) =>
  request<null>(`catalog/admin/products/${productId}/price-history/${pointId}`, {
    method: "PATCH",
    body: { priceMinor },
  });

export const deleteProductPricePoint = (productId: number | string, pointId: number) =>
  request<null>(`catalog/admin/products/${productId}/price-history/${pointId}`, {
    method: "DELETE",
  });

export const getProductImages = (productId: number | string) =>
  request<IProductImage[]>(`catalog/admin/products/${productId}/images`);

export const uploadProductImage = (productId: number | string, file: File) => {
  const formData = new FormData();
  formData.append("image", file);

  return uploadFile<IProductImage>(`catalog/admin/products/${productId}/images`, formData);
};

export const deleteProductImage = (productId: number | string, imageId: number) =>
  request<null>(`catalog/admin/products/${productId}/images/${imageId}`, {
    method: "DELETE",
  });
