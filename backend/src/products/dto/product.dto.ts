import { ApiProperty } from '@nestjs/swagger';
import { ProductStatus } from '@prisma/client';
import { IsEnum, IsInt, IsNotEmpty, IsObject, IsOptional, IsString, Matches, MaxLength, Min } from 'class-validator';
import { CURRENCY_PATTERN, SLUG_PATTERN } from '@/common/constants/validation';

export class CreateProductDto {
  @ApiProperty({ type: Number })
  @IsInt()
  @Min(1)
  categoryId: number;

  @ApiProperty({ type: String })
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  sku: string;

  @ApiProperty({ type: String })
  @IsString()
  @MaxLength(255)
  @Matches(SLUG_PATTERN, { message: 'The slug may contain only lowercase letters, digits and dashes.' })
  slug: string;

  @ApiProperty({ type: String })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name: string;

  @ApiProperty({ type: String, nullable: true, required: false })
  @IsOptional()
  @IsString()
  description?: string | null;

  @ApiProperty({ type: Number })
  @IsInt()
  @Min(0)
  priceMinor: number;

  @ApiProperty({ type: String })
  @IsString()
  @Matches(CURRENCY_PATTERN, { message: 'The currency must be a three-letter uppercase code.' })
  currency: string;

  @ApiProperty({ type: Object, required: false })
  @IsOptional()
  @IsObject()
  attributeValues?: Record<string, unknown>;
}

export class UpdateProductDto {
  @ApiProperty({ type: String })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name: string;

  @ApiProperty({ type: String, nullable: true, required: false })
  @IsOptional()
  @IsString()
  description?: string | null;

  @ApiProperty({ type: Number })
  @IsInt()
  @Min(0)
  priceMinor: number;

  @ApiProperty({ enum: ProductStatus })
  @IsEnum(ProductStatus)
  status: ProductStatus;

  @ApiProperty({ type: Object, required: false })
  @IsOptional()
  @IsObject()
  attributeValues?: Record<string, unknown>;
}

export class SetPriceDto {
  @ApiProperty({ type: Number })
  @IsInt()
  @Min(0)
  priceMinor: number;
}
