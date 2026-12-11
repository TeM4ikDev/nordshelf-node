import { ProductStatus } from '@prisma/client';

export type AttributeValue = string | number | boolean;

export interface ProductEntity {
  id: number;
  categoryId: number;
  sku: string;
  slug: string;
  name: string;
  description: string | null;
  priceMinor: number;
  currency: string;
  status: ProductStatus;
  attributes: Record<string, AttributeValue>;
  images: string[];
}

export interface ResolvedAttributeValue {
  attributeId: number;
  valueString: string | null;
  valueNumber: number | null;
  valueBool: boolean | null;
  optionId: number | null;
}

export interface PricePoint {
  id: number | null;
  priceMinor: number;
  recordedAt: Date;
}

export interface PriceHistory {
  currency: string;
  from: Date;
  to: Date;
  points: PricePoint[];
}
