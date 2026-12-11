import { ForbiddenException, UnauthorizedException, UnprocessableEntityException } from '@nestjs/common';

export class InvalidCredentialsException extends UnauthorizedException {
  constructor() {
    super('Invalid email or password.');
  }
}

export class AccountBannedException extends ForbiddenException {
  constructor() {
    super('This account has been banned.');
  }
}

export class EmailNotVerifiedException extends ForbiddenException {
  constructor() {
    super('Please confirm your email address first.');
  }
}

export class InvalidRefreshTokenException extends UnauthorizedException {
  constructor() {
    super('The refresh token is invalid or expired.');
  }
}

export class InvalidVerificationTokenException extends UnprocessableEntityException {
  constructor() {
    super('The verification link is invalid or has already been used.');
  }
}
