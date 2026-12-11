import { ApiOkResponse } from '@nestjs/swagger';
import { Controller, Get, Param, Query } from '@nestjs/common';
import { PriceHistoryResponseDto, ProductListResponseDto, ProductResponseDto } from './dto/product-response.dto';
import { PriceHistoryQueryDto, PublicProductsQueryDto } from './dto/product-queries.dto';
import { PricesService } from './prices/prices.service';
import { ProductsService } from './products.service';

@Controller('catalog/products')
export class ProductsController {
  constructor(
    private readonly products: ProductsService,
    private readonly prices: PricesService,
  ) {}

  @ApiOkResponse({ type: ProductListResponseDto })
  @Get()
  async list(@Query() query: PublicProductsQueryDto): Promise<ProductListResponseDto> {
    const list = await this.products.listPublic(query.categoryIds ?? null, query.page, query.perPage);
    return { data: list.items.map((product) => ProductResponseDto.from(product)), total: list.total };
  }

  @ApiOkResponse({ type: ProductResponseDto })
  @Get(':idOrSlug')
  async show(@Param('idOrSlug') idOrSlug: string): Promise<ProductResponseDto> {
    return ProductResponseDto.from(await this.products.findPublic(idOrSlug));
  }

  @ApiOkResponse({ type: PriceHistoryResponseDto })
  @Get(':idOrSlug/price-history')
  async priceHistory(@Param('idOrSlug') idOrSlug: string, @Query() query: PriceHistoryQueryDto): Promise<PriceHistoryResponseDto> {
    return PriceHistoryResponseDto.from(await this.prices.publicHistory(idOrSlug, query.days));
  }
}
