import { ProductStatus } from '@prisma/client';
import { ApiProperty } from '@nestjs/swagger';
import { PriceHistory, ProductEntity } from '../entities/product.entities';

export class ProductResponseDto {
  @ApiProperty({ type: Number })
  id: number;
  @ApiProperty({ type: Number })
  categoryId: number;
  @ApiProperty({ type: String })
  sku: string;
  @ApiProperty({ type: String })
  slug: string;
  @ApiProperty({ type: String })
  name: string;
  @ApiProperty({ type: String, nullable: true })
  description: string | null;
  @ApiProperty({ type: Number })
  priceMinor: number;
  @ApiProperty({ type: String })
  currency: string;
  @ApiProperty({ enum: ProductStatus })
  status: ProductStatus;
  @ApiProperty({ type: 'object', additionalProperties: { oneOf: [{ type: 'string' }, { type: 'number' }, { type: 'boolean' }] } })
  attributes: Record<string, string | number | boolean>;
  @ApiProperty({ type: String, isArray: true })
  images: string[];

  static from(product: ProductEntity): ProductResponseDto {
    return {
      id: product.id,
      categoryId: product.categoryId,
      sku: product.sku,
      slug: product.slug,
      name: product.name,
      description: product.description,
      priceMinor: product.priceMinor,
      currency: product.currency,
      status: product.status,
      attributes: product.attributes,
      images: product.images,
    };
  }
}

export class ProductListResponseDto {
  @ApiProperty({ type: () => ProductResponseDto, isArray: true })
  data: ProductResponseDto[];
  @ApiProperty({ type: Number })
  total: number;
}

export class PriceHistoryPointDto {
  @ApiProperty({ type: Number, nullable: true })
  id: number | null;
  @ApiProperty({ type: Number })
  priceMinor: number;
  @ApiProperty({ type: String })
  recordedAt: string;
}

export class PriceHistoryResponseDto {
  @ApiProperty({ type: String })
  currency: string;
  @ApiProperty({ type: String })
  from: string;
  @ApiProperty({ type: String })
  to: string;
  @ApiProperty({ type: () => PriceHistoryPointDto, isArray: true })
  points: PriceHistoryPointDto[];

  static from(history: PriceHistory): PriceHistoryResponseDto {
    return {
      currency: history.currency,
      from: history.from.toISOString(),
      to: history.to.toISOString(),
      points: history.points.map((point) => ({ id: point.id, priceMinor: point.priceMinor, recordedAt: point.recordedAt.toISOString() })),
    };
  }
}

export class ProductImageResponseDto {
  @ApiProperty({ type: Number })
  id: number;
  @ApiProperty({ type: Number })
  productId: number;
  @ApiProperty({ type: String })
  url: string;
  @ApiProperty({ type: Number })
  position: number;

  static from(image: { id: number; productId: number; url: string; position: number }): ProductImageResponseDto {
    return { id: image.id, productId: image.productId, url: image.url, position: image.position };
  }
}
