import { ConflictException, NotFoundException } from '@nestjs/common';

export class AttributeNotFoundException extends NotFoundException {
  constructor() {
    super('Attribute not found.');
  }
}

export class AttributeCodeTakenException extends ConflictException {
  constructor(code: string) {
    super(`The attribute code "${code}" is already taken.`);
  }
}
