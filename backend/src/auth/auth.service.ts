import { Transactional } from '@nestjs-cls/transactional';
import { Injectable } from '@nestjs/common';
import { User } from '@prisma/client';
import { randomBytes } from 'node:crypto';
import { AppConfig } from '@/config/app.config';
import { NotificationEvent } from '@/common/events/notification-events';
import { MailService } from '@/mail/mail.service';
import { NotificationsService, PendingNotification } from '@/notifications/notifications.service';
import { SessionsService } from '@/sessions/sessions.service';
import { EmailAlreadyTakenException } from '@/users/exceptions/user.exceptions';
import { PasswordService } from '@/users/password.service';
import { NewUser, UsersService } from '@/users/users.service';
import { AuthResult } from './dto/auth-response.dto';
import {
  AccountBannedException,
  EmailNotVerifiedException,
  InvalidCredentialsException,
  InvalidRefreshTokenException,
  InvalidVerificationTokenException,
} from './exceptions/auth.exceptions';
import { TokenService } from './token.service';

const VERIFICATION_TOKEN_BYTES = 32;

export interface Registration {
  name: string;
  email: string;
  phone: string | null;
  password: string;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly users: UsersService,
    private readonly sessions: SessionsService,
    private readonly passwords: PasswordService,
    private readonly tokens: TokenService,
    private readonly mail: MailService,
    private readonly config: AppConfig,
    private readonly notifications: NotificationsService,
  ) {}

  async register(input: Registration): Promise<User> {
    const email = input.email.toLowerCase();
    if (await this.users.emailExists(email)) {
      throw new EmailAlreadyTakenException();
    }

    const verificationToken = randomBytes(VERIFICATION_TOKEN_BYTES).toString('hex');
    const { user, welcome } = await this.createAccount({
      name: input.name,
      email,
      phone: input.phone,
      passwordHash: await this.passwords.hash(input.password),
      verificationToken,
    });

    await this.mail.trySend({ to: user.email, subject: 'Confirm your email', text: this.verificationText(user.name, verificationToken) });
    await this.notifications.dispatch([welcome]);

    return user;
  }

  @Transactional()
  private async createAccount(data: NewUser): Promise<{ user: User; welcome: PendingNotification }> {
    const user = await this.users.create(data);
    const welcome = await this.notifications.enqueue(NotificationEvent.UserRegistered, {
      userId: user.id,
      email: user.email,
      name: user.name,
    });
    return { user, welcome };
  }

  async login(emailInput: string, password: string): Promise<AuthResult> {
    const user = await this.users.findByEmail(emailInput.toLowerCase());
    if (!user || !(await this.passwords.verify(password, user.passwordHash))) {
      throw new InvalidCredentialsException();
    }
    if (user.banned) {
      throw new AccountBannedException();
    }
    if (!user.emailVerifiedAt) {
      throw new EmailNotVerifiedException();
    }
    return this.startSession(user);
  }

  async refresh(refreshToken: string): Promise<AuthResult> {
    const previousHash = this.tokens.hashRefresh(refreshToken);
    const session = await this.sessions.findByRefreshHash(previousHash);
    if (!session) {
      await this.endSessionOfReusedToken(previousHash);
      throw new InvalidRefreshTokenException();
    }
    const user = await this.users.findById(session.userId);
    if (!user || user.banned) {
      throw new InvalidRefreshTokenException();
    }

    const nextToken = this.tokens.newRefreshToken();
    const rotated = await this.sessions.rotate(session.id, previousHash, this.tokens.hashRefresh(nextToken), this.tokens.refreshExpiry());
    if (!rotated) {
      throw new InvalidRefreshTokenException();
    }
    return this.result(user, session.id, nextToken);
  }

  private async endSessionOfReusedToken(hash: string): Promise<void> {
    const reused = await this.sessions.findByPreviousRefreshHash(hash);
    if (reused) {
      await this.sessions.end(reused.id);
    }
  }

  async logout(sessionId: string): Promise<void> {
    return this.sessions.end(sessionId);
  }

  async verifyEmail(token: string): Promise<User> {
    const user = await this.users.findByVerificationToken(token);
    if (!user) {
      throw new InvalidVerificationTokenException();
    }
    return this.users.markEmailVerified(user.id);
  }

  @Transactional()
  private async startSession(user: User): Promise<AuthResult> {
    const refreshToken = this.tokens.newRefreshToken();
    const session = await this.sessions.create(user.id, this.tokens.hashRefresh(refreshToken), this.tokens.refreshExpiry());
    return this.result(user, session.id, refreshToken);
  }

  private async result(user: User, sessionId: string, refreshToken: string): Promise<AuthResult> {
    const accessToken = await this.tokens.issueAccess({ sub: user.id, sid: sessionId, role: user.role });
    return { accessToken, refreshToken, expiresIn: this.tokens.accessTtlSeconds, user };
  }

  private verificationText(name: string, token: string): string {
    const link = `${this.config.clientUrl.replace(/\/$/, '')}/verify-email?token=${token}`;
    return `Hi ${name},\n\nPlease confirm your email by opening the link below:\n${link}\n\nIf you did not create an account, you can ignore this email.`;
  }
}
