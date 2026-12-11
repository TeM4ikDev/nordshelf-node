import { Transactional } from '@nestjs-cls/transactional';
import { Injectable } from '@nestjs/common';
import { User } from '@prisma/client';
import { SessionsService } from '@/sessions/sessions.service';
import { EmailChangeNotAllowedException, WrongCurrentPasswordException } from './exceptions/user.exceptions';
import { PasswordService } from './password.service';
import { UsersService } from './users.service';

export interface ProfileUpdate {
  name: string;
  phone: string | null;
  email: string;
}

@Injectable()
export class ProfileService {
  constructor(
    private readonly users: UsersService,
    private readonly sessions: SessionsService,
    private readonly passwords: PasswordService,
  ) {}

  async update(userId: string, update: ProfileUpdate): Promise<User> {
    const user = await this.users.getById(userId);
    if (update.email.toLowerCase() !== user.email.toLowerCase()) {
      throw new EmailChangeNotAllowedException();
    }
    return this.users.updateProfile(userId, { name: update.name, phone: update.phone });
  }

  @Transactional()
  async changePassword(userId: string, currentPassword: string, newPassword: string): Promise<void> {
    const user = await this.users.getById(userId);
    if (!(await this.passwords.verify(currentPassword, user.passwordHash))) {
      throw new WrongCurrentPasswordException();
    }
    await this.users.updatePassword(userId, await this.passwords.hash(newPassword));
    await this.sessions.endAllForUser(userId);
  }

  @Transactional()
  async remove(userId: string): Promise<void> {
    await this.users.getById(userId);
    await this.users.softDelete(userId);
    await this.sessions.endAllForUser(userId);
  }
}
