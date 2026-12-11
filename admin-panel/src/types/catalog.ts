import type { Schemas } from "./api";

export const AttributeTypes = {
  String: "string",
  Number: "number",
  Bool: "bool",
  Enum: "enum",
} as const;

export type AttributeType = (typeof AttributeTypes)[keyof typeof AttributeTypes];

export const AttributeTypeOptions: { label: string; value: AttributeType }[] = [
  { label: "Text", value: AttributeTypes.String },
  { label: "Number", value: AttributeTypes.Number },
  { label: "Boolean", value: AttributeTypes.Bool },
  { label: "Enum (options list)", value: AttributeTypes.Enum },
];

export const ProductStatuses = {
  Draft: "draft",
  Active: "active",
  Inactive: "inactive",
} as const;

export type ProductStatus = (typeof ProductStatuses)[keyof typeof ProductStatuses];

export const ProductStatusOptions: { label: string; value: ProductStatus }[] = [
  { label: "Draft", value: ProductStatuses.Draft },
  { label: "Active", value: ProductStatuses.Active },
  { label: "Inactive", value: ProductStatuses.Inactive },
];

export type ICategory = Schemas["CategoryResponseDto"];
export type IAttribute = Schemas["AttributeResponseDto"];
export type IAttributeOption = IAttribute["options"][number];
export type IProduct = Schemas["ProductResponseDto"];
export type IAttributeFacet = Schemas["AttributeValueCountDto"];
export type IPricePoint = Schemas["PriceHistoryPointDto"];
export type IPriceHistory = Schemas["PriceHistoryResponseDto"];
export type IStock = Schemas["StockResponseDto"];
export type IProductImage = Schemas["ProductImageResponseDto"];
export type ICategoryAttribute = Schemas["CategoryAttributeResponseDto"];
