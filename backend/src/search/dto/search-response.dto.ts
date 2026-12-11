import { ApiProperty } from '@nestjs/swagger';
import { ProductResponseDto } from '@/products/dto/product-response.dto';

export class CategoryCountDto {
  @ApiProperty({ type: Number })
  id: number;
  @ApiProperty({ type: Number, nullable: true })
  parentId: number | null;
  @ApiProperty({ type: String })
  name: string;
  @ApiProperty({ type: Number })
  count: number;
}

export class FacetValueDto {
  @ApiProperty({ type: String })
  value: string;
  @ApiProperty({ type: Number })
  count: number;
}

export class AttributeFacetDto {
  @ApiProperty({ type: String })
  code: string;
  @ApiProperty({ type: String })
  name: string;
  @ApiProperty({ type: () => FacetValueDto, isArray: true })
  values: FacetValueDto[];
}

export class PriceRangeDto {
  @ApiProperty({ type: Number })
  min: number;
  @ApiProperty({ type: Number })
  max: number;
}

export class SearchFacetsDto {
  @ApiProperty({ type: () => CategoryCountDto, isArray: true })
  categories: CategoryCountDto[];
  @ApiProperty({ type: () => AttributeFacetDto, isArray: true })
  attributes: AttributeFacetDto[];
  @ApiProperty({ type: () => PriceRangeDto, nullable: true })
  price: PriceRangeDto | null;
  @ApiProperty({ type: Number })
  inStock: number;
}

export class SearchResponseDto {
  @ApiProperty({ type: () => ProductResponseDto, isArray: true })
  data: ProductResponseDto[];
  @ApiProperty({ type: Number })
  total: number;
  @ApiProperty({ type: () => SearchFacetsDto })
  facets: SearchFacetsDto;
}
