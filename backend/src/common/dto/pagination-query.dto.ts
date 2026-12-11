import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';
import { toOptionalInt } from '../utils/query.transformers';

export const MAX_PER_PAGE = 100;
export const DEFAULT_PER_PAGE = 20;

export class PaginationQueryDto {
  @ApiProperty({ type: Number, required: false })
  @Transform(toOptionalInt)
  @IsOptional()
  @IsInt()
  @Min(1)
  page: number = 1;

  @ApiProperty({ type: Number, required: false })
  @Transform(toOptionalInt)
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(MAX_PER_PAGE)
  perPage: number = DEFAULT_PER_PAGE;
}
