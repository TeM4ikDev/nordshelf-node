import { ConflictException, ForbiddenException, NotFoundException, UnprocessableEntityException } from '@nestjs/common';

export class UserNotFoundException extends NotFoundException {
  constructor() {
    super('User not found.');
  }
}

export class EmailAlreadyTakenException extends ConflictException {
  constructor() {
    super('This email is already registered.');
  }
}

export class EmailChangeNotAllowedException extends UnprocessableEntityException {
  constructor() {
    super('The email address cannot be changed.');
  }
}

export class WrongCurrentPasswordException extends UnprocessableEntityException {
  constructor() {
    super('The current password is incorrect.');
  }
}

export class OwnRoleChangeException extends ForbiddenException {
  constructor() {
    super('You cannot change your own role.');
  }
}

export class SelfBanException extends ForbiddenException {
  constructor() {
    super('You cannot ban yourself.');
  }
}
