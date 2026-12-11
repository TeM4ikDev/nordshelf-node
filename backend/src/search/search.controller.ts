import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiQuery } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { UserThrottlerGuard } from '@/common/guards/user-throttler.guard';
import { ProductResponseDto } from '@/products/dto/product-response.dto';
import { SearchResponseDto } from './dto/search-response.dto';
import { parseSearchQuery } from './search-query.parser';
import { SearchService } from './search.service';

const SEARCH_LIMIT = 60;
const SEARCH_WINDOW_MS = 60_000;

@Controller('search')
@UseGuards(UserThrottlerGuard)
@Throttle({ default: { limit: SEARCH_LIMIT, ttl: SEARCH_WINDOW_MS } })
export class SearchController {
  constructor(private readonly search: SearchService) {}

  @ApiOkResponse({ type: SearchResponseDto })
  @Get()
  @ApiQuery({ name: 'q', required: false })
  @ApiQuery({ name: 'categoryIds', required: false, type: [Number] })
  @ApiQuery({ name: 'minPrice', required: false, type: Number })
  @ApiQuery({ name: 'maxPrice', required: false, type: Number })
  @ApiQuery({ name: 'inStock', required: false, type: Number })
  @ApiQuery({ name: 'sort', required: false, enum: ['relevance', 'oldest', 'newest', 'price_asc', 'price_desc', 'name'] })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'perPage', required: false, type: Number })
  async run(@Query() raw: Record<string, unknown>): Promise<SearchResponseDto> {
    const result = await this.search.execute(parseSearchQuery(raw));
    return { data: result.items.map((product) => ProductResponseDto.from(product)), total: result.total, facets: result.facets };
  }
}
