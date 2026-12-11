import { ApiCreatedResponse, ApiOkResponse } from '@nestjs/swagger';
import { Body, Controller, Delete, Get, HttpCode, Param, ParseIntPipe, Patch, Post } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { Auth } from '@/common/decorators/auth.decorator';
import { CategoriesService } from './categories.service';
import { AssignAttributeDto, CreateCategoryDto, UpdateCategoryDto } from './dto/category.dto';
import { AttributeValueCountDto, CategoryAttributeResponseDto, CategoryResponseDto } from './dto/category-response.dto';

@Controller('catalog/admin/categories')
@Auth(UserRole.ADMIN)
export class AdminCategoriesController {
  constructor(private readonly categories: CategoriesService) {}

  @ApiOkResponse({ type: CategoryResponseDto, isArray: true })
  @Get()
  async tree(): Promise<CategoryResponseDto[]> {
    return (await this.categories.tree()).map((node) => CategoryResponseDto.from(node));
  }

  @ApiCreatedResponse({ type: CategoryResponseDto })
  @Post()
  async create(@Body() dto: CreateCategoryDto): Promise<CategoryResponseDto> {
    const created = await this.categories.create({
      parentId: dto.parentId ?? null,
      name: dto.name,
      slug: dto.slug,
      position: dto.position ?? null,
    });
    return CategoryResponseDto.from(created);
  }

  @ApiOkResponse({ type: CategoryResponseDto })
  @Patch(':id')
  async update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateCategoryDto): Promise<CategoryResponseDto> {
    const updated = await this.categories.update(id, {
      parentId: dto.parentId ?? null,
      name: dto.name,
      slug: dto.slug,
      position: dto.position ?? null,
    });
    return CategoryResponseDto.from(updated);
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(@Param('id', ParseIntPipe) id: number): Promise<void> {
    await this.categories.delete(id);
  }

  @ApiOkResponse({ type: CategoryAttributeResponseDto, isArray: true })
  @Get(':id/attributes')
  async attributes(@Param('id', ParseIntPipe) id: number): Promise<CategoryAttributeResponseDto[]> {
    const rows = await this.categories.listAttributesOf(id);
    return rows.map((row) => CategoryAttributeResponseDto.from(row));
  }

  @Post(':id/attributes')
  @HttpCode(204)
  async assign(@Param('id', ParseIntPipe) id: number, @Body() dto: AssignAttributeDto): Promise<void> {
    await this.categories.assignAttribute(id, dto.attributeId, dto.isRequired ?? false, dto.position ?? 0);
  }

  @ApiOkResponse({ type: AttributeValueCountDto, isArray: true })
  @Get(':id/attribute-values')
  async attributeValues(@Param('id', ParseIntPipe) id: number): Promise<AttributeValueCountDto[]> {
    return this.categories.attributeValues(id);
  }
}
