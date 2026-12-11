import { InjectTransaction } from '@nestjs-cls/transactional';
import { Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { CategoryHasProductsException } from '@/categories/exceptions/category.exceptions';
import { CATEGORY_DELETING_EVENT, CategoryDeletingEvent } from '@/categories/events/category.events';
import { Tx } from '@/prisma/transaction';

@Injectable()
export class ProductsCategoryListener {
  constructor(@InjectTransaction() private readonly db: Tx) {}

  @OnEvent(CATEGORY_DELETING_EVENT, { suppressErrors: false })
  async refuseWhenProductsRemain(event: CategoryDeletingEvent): Promise<void> {
    if ((await this.db.product.count({ where: { categoryId: { in: event.categoryIds }, deletedAt: null } })) > 0) {
      throw new CategoryHasProductsException();
    }
  }
}
