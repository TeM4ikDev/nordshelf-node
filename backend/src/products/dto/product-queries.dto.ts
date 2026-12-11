import { ApiProperty } from '@nestjs/swagger';
import { ProductStatus } from '@prisma/client';
import { Transform } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { PaginationQueryDto } from '@/common/dto/pagination-query.dto';
import { toIntList, toOptionalInt } from '@/common/utils/query.transformers';

const MAX_SEARCH_LENGTH = 100;
const DEFAULT_HISTORY_DAYS = 30;
const MAX_HISTORY_DAYS = 365;

export class AdminProductsQueryDto extends PaginationQueryDto {
  @ApiProperty({ type: Number, required: false })
  @Transform(toOptionalInt)
  @IsOptional()
  @IsInt()
  @Min(1)
  categoryId?: number;

  @ApiProperty({ enum: ProductStatus, required: false })
  @IsOptional()
  @IsEnum(ProductStatus)
  status?: ProductStatus;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  @MaxLength(MAX_SEARCH_LENGTH)
  search?: string;
}

export class PublicProductsQueryDto extends PaginationQueryDto {
  @ApiProperty({ type: Number, isArray: true, required: false })
  @Transform(toIntList)
  @IsOptional()
  categoryIds?: number[];
}

export class PriceHistoryQueryDto {
  @ApiProperty({ type: Number, required: false })
  @Transform(toOptionalInt)
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(MAX_HISTORY_DAYS)
  days: number = DEFAULT_HISTORY_DAYS;
}
