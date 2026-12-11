import { ApiCreatedResponse, ApiOkResponse } from '@nestjs/swagger';
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Put,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { UserRole } from '@prisma/client';
import { Auth } from '@/common/decorators/auth.decorator';
import { CreateProductDto, SetPriceDto, UpdateProductDto } from './dto/product.dto';
import { AdminProductsQueryDto, PriceHistoryQueryDto } from './dto/product-queries.dto';
import { PriceHistoryResponseDto, ProductImageResponseDto, ProductListResponseDto, ProductResponseDto } from './dto/product-response.dto';
import { ImagesService, MAX_IMAGE_BYTES, UploadedImage } from './images/images.service';
import { PricesService } from './prices/prices.service';
import { ProductsService } from './products.service';

@Controller('catalog/admin/products')
@Auth(UserRole.ADMIN)
export class AdminProductsController {
  constructor(
    private readonly products: ProductsService,
    private readonly prices: PricesService,
    private readonly images: ImagesService,
  ) {}

  @ApiOkResponse({ type: ProductListResponseDto })
  @Get()
  async list(@Query() query: AdminProductsQueryDto): Promise<ProductListResponseDto> {
    const list = await this.products.listForAdmin({
      categoryId: query.categoryId ?? null,
      status: query.status ?? null,
      search: query.search ?? null,
      page: query.page,
      perPage: query.perPage,
    });
    return { data: list.items.map((product) => ProductResponseDto.from(product)), total: list.total };
  }

  @ApiCreatedResponse({ type: ProductResponseDto })
  @Post()
  async create(@Body() dto: CreateProductDto): Promise<ProductResponseDto> {
    const product = await this.products.create({
      categoryId: dto.categoryId,
      sku: dto.sku,
      slug: dto.slug,
      name: dto.name,
      description: dto.description ?? null,
      priceMinor: dto.priceMinor,
      currency: dto.currency,
      attributeValues: dto.attributeValues ?? {},
    });
    return ProductResponseDto.from(product);
  }

  @ApiOkResponse({ type: ProductResponseDto })
  @Get(':id')
  async show(@Param('id') id: string): Promise<ProductResponseDto> {
    return ProductResponseDto.from(await this.products.findForAdmin(id));
  }

  @ApiOkResponse({ type: ProductResponseDto })
  @Patch(':id')
  async update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateProductDto): Promise<ProductResponseDto> {
    const product = await this.products.update(id, {
      name: dto.name,
      description: dto.description,
      priceMinor: dto.priceMinor,
      status: dto.status,
      attributeValues: dto.attributeValues ?? null,
    });
    return ProductResponseDto.from(product);
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(@Param('id', ParseIntPipe) id: number): Promise<void> {
    await this.products.delete(id);
  }

  @ApiOkResponse({ type: PriceHistoryResponseDto })
  @Get(':id/price-history')
  async priceHistory(@Param('id', ParseIntPipe) id: number, @Query() query: PriceHistoryQueryDto): Promise<PriceHistoryResponseDto> {
    return PriceHistoryResponseDto.from(await this.prices.adminHistory(id, query.days));
  }

  @ApiOkResponse({ type: ProductResponseDto })
  @Put(':id/price')
  async setPrice(@Param('id', ParseIntPipe) id: number, @Body() dto: SetPriceDto): Promise<ProductResponseDto> {
    return ProductResponseDto.from(await this.prices.setPrice(id, dto.priceMinor));
  }

  @Patch(':id/price-history/:pointId')
  @HttpCode(204)
  async editPoint(
    @Param('id', ParseIntPipe) id: number,
    @Param('pointId', ParseIntPipe) pointId: number,
    @Body() dto: SetPriceDto,
  ): Promise<void> {
    await this.prices.editPoint(id, pointId, dto.priceMinor);
  }

  @Delete(':id/price-history/:pointId')
  @HttpCode(204)
  async deletePoint(@Param('id', ParseIntPipe) id: number, @Param('pointId', ParseIntPipe) pointId: number): Promise<void> {
    await this.prices.deletePoint(id, pointId);
  }

  @ApiOkResponse({ type: ProductImageResponseDto, isArray: true })
  @Get(':id/images')
  async listImages(@Param('id', ParseIntPipe) id: number): Promise<ProductImageResponseDto[]> {
    const rows = await this.images.list(id);
    return rows.map((row) => ProductImageResponseDto.from(row));
  }

  @ApiCreatedResponse({ type: ProductImageResponseDto })
  @Post(':id/images')
  @UseInterceptors(FileInterceptor('image', { limits: { fileSize: MAX_IMAGE_BYTES } }))
  async uploadImage(
    @Param('id', ParseIntPipe) id: number,
    @UploadedFile() file: UploadedImage | undefined,
  ): Promise<ProductImageResponseDto> {
    return ProductImageResponseDto.from(await this.images.upload(id, file));
  }

  @Delete(':id/images/:imageId')
  @HttpCode(204)
  async deleteImage(@Param('id', ParseIntPipe) id: number, @Param('imageId', ParseIntPipe) imageId: number): Promise<void> {
    await this.images.delete(id, imageId);
  }
}
