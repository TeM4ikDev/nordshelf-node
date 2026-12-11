import { UnprocessableEntityException, ValidationPipe } from '@nestjs/common';
import { ValidationError } from 'class-validator';

const VALIDATION_MESSAGE = 'The given data was invalid.';

const collect = (errors: ValidationError[], prefix: string, into: Record<string, string[]>): void => {
  for (const error of errors) {
    const path = prefix === '' ? error.property : `${prefix}.${error.property}`;
    if (error.constraints) {
      into[path] = Object.values(error.constraints);
    }
    if (error.children && error.children.length > 0) {
      collect(error.children, path, into);
    }
  }
};

export const createValidationPipe = (): ValidationPipe =>
  new ValidationPipe({
    whitelist: true,
    transform: true,
    transformOptions: { enableImplicitConversion: false },
    exceptionFactory: (errors) => {
      const fields: Record<string, string[]> = {};
      collect(errors, '', fields);
      return new UnprocessableEntityException({ message: VALIDATION_MESSAGE, errors: fields });
    },
  });
