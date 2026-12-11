import { Module } from '@nestjs/common';
import { CategoriesModule } from '@/categories/categories.module';
import { ProductsModule } from '@/products/products.module';
import { SearchController } from './search.controller';
import { SearchSqlService } from './search-sql.service';
import { SearchService } from './search.service';

@Module({
  imports: [ProductsModule, CategoriesModule],
  controllers: [SearchController],
  providers: [SearchService, SearchSqlService],
})
export class SearchModule {}
