import { ConflictException, NotFoundException, UnprocessableEntityException } from '@nestjs/common';

export class CategoryNotFoundException extends NotFoundException {
  constructor() {
    super('Category not found.');
  }
}

export class CategorySlugTakenException extends ConflictException {
  constructor(slug: string) {
    super(`The category slug "${slug}" is already taken.`);
  }
}

export class CategoryHasProductsException extends ConflictException {
  constructor() {
    super('The category or its subcategories still contain products.');
  }
}

export class CategoryCycleException extends UnprocessableEntityException {
  constructor() {
    super('A category cannot be moved into itself or its own subcategory.');
  }
}
