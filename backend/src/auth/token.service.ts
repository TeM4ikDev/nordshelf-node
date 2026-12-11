import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { UserRole } from '@prisma/client';
import { createHash, randomBytes } from 'node:crypto';
import { AppConfig } from '@/config/app.config';

export interface AccessClaims {
  sub: string;
  sid: string;
  role: UserRole;
}

const REFRESH_TOKEN_BYTES = 48;
const MILLISECONDS_IN_SECOND = 1000;

@Injectable()
export class TokenService {
  constructor(
    private readonly jwt: JwtService,
    private readonly config: AppConfig,
  ) {}

  get accessTtlSeconds(): number {
    return this.config.accessTtlSeconds;
  }

  async issueAccess(claims: AccessClaims): Promise<string> {
    return this.jwt.signAsync(claims, { expiresIn: this.config.accessTtlSeconds });
  }

  newRefreshToken(): string {
    return randomBytes(REFRESH_TOKEN_BYTES).toString('hex');
  }

  hashRefresh(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  refreshExpiry(): Date {
    return new Date(Date.now() + this.config.refreshTtlSeconds * MILLISECONDS_IN_SECOND);
  }
}
