import { Module } from '@nestjs/common';
import { CategoriesModule } from '@/categories/categories.module';
import { AdminProductsController } from './admin-products.controller';
import { AttributeValueResolver } from './attribute-value.resolver';
import { ImageStorageService } from './images/image-storage.service';
import { ImagesService } from './images/images.service';
import { PricesService } from './prices/prices.service';
import { ProductsCategoryListener } from './products-category.listener';
import { ProductsController } from './products.controller';
import { ProductsService } from './products.service';

@Module({
  imports: [CategoriesModule],
  controllers: [ProductsController, AdminProductsController],
  providers: [ProductsCategoryListener, ProductsService, PricesService, ImagesService, ImageStorageService, AttributeValueResolver],
  exports: [ProductsService],
})
export class ProductsModule {}
