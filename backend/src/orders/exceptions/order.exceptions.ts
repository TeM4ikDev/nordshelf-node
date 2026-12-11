import { ConflictException, ForbiddenException, NotFoundException, UnprocessableEntityException } from '@nestjs/common';

export class OrderNotFoundException extends NotFoundException {
  constructor() {
    super('Order not found.');
  }
}

export class OrderActionForbiddenException extends ForbiddenException {
  constructor() {
    super('You are not allowed to do this.');
  }
}

export class ProductUnavailableException extends UnprocessableEntityException {
  constructor(productId: number) {
    super(`The product ${productId} is not available.`);
  }
}

export class MixedCurrenciesException extends UnprocessableEntityException {
  constructor() {
    super('All items of an order must use the same currency.');
  }
}

export class InvalidStatusTransitionException extends ConflictException {
  constructor(from: string, to: string) {
    super(`An order cannot go from ${from} to ${to}.`);
  }
}

export class DeliveryNotAvailableException extends UnprocessableEntityException {
  constructor() {
    super('Delivery cannot be advanced for this order.');
  }
}

export class UnexpectedDeliveryStageException extends ConflictException {
  constructor(next: string) {
    super(`The next delivery stage is ${next}.`);
  }
}

export class IdempotencyKeyReusedException extends ConflictException {
  constructor() {
    super('This idempotency key is already in use.');
  }
}
