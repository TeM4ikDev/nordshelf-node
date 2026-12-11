import { ApiOkResponse } from '@nestjs/swagger';
import { Controller, Get } from '@nestjs/common';
import { CategoriesService } from './categories.service';
import { CategoryResponseDto } from './dto/category-response.dto';

@Controller('catalog/categories')
export class CategoriesController {
  constructor(private readonly categories: CategoriesService) {}

  @ApiOkResponse({ type: CategoryResponseDto, isArray: true })
  @Get()
  async tree(): Promise<CategoryResponseDto[]> {
    return (await this.categories.tree()).map((node) => CategoryResponseDto.from(node));
  }
}
