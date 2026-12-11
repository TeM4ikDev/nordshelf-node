import { ConflictException, NotFoundException, UnprocessableEntityException } from '@nestjs/common';

export class ProductNotFoundException extends NotFoundException {
  constructor() {
    super('Product not found.');
  }
}

export class ProductSkuTakenException extends ConflictException {
  constructor(sku: string) {
    super(`The SKU "${sku}" is already taken.`);
  }
}

export class ProductSlugTakenException extends ConflictException {
  constructor(slug: string) {
    super(`The product slug "${slug}" is already taken.`);
  }
}

export class RequiredAttributeMissingException extends UnprocessableEntityException {
  constructor(code: string) {
    super(`The attribute "${code}" is required for this category.`);
  }
}

export class InvalidAttributeValueException extends UnprocessableEntityException {
  constructor(code: string, expected: string) {
    super(`The attribute "${code}" must be ${expected}.`);
  }
}

export class UnknownAttributeOptionException extends UnprocessableEntityException {
  constructor(code: string, value: string) {
    super(`"${value}" is not a valid option of the attribute "${code}".`);
  }
}

export class PricePointNotFoundException extends NotFoundException {
  constructor() {
    super('Price record not found.');
  }
}

export class LastPricePointException extends UnprocessableEntityException {
  constructor() {
    super('The last remaining price record cannot be deleted.');
  }
}

export class ImageNotFoundException extends NotFoundException {
  constructor() {
    super('Image not found.');
  }
}

export class UnsupportedImageException extends UnprocessableEntityException {
  constructor() {
    super('Only JPEG, PNG and WebP images up to 5 MB are accepted.');
  }
}
