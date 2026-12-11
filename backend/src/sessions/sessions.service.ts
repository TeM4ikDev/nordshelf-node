import { InjectTransaction } from '@nestjs-cls/transactional';
import { Injectable } from '@nestjs/common';
import { Session } from '@prisma/client';
import { Tx } from '@/prisma/transaction';

@Injectable()
export class SessionsService {
  constructor(@InjectTransaction() private readonly db: Tx) {}

  async create(userId: string, refreshTokenHash: string, expiresAt: Date): Promise<Session> {
    return this.db.session.create({ data: { userId, refreshTokenHash, expiresAt } });
  }

  async findActive(id: string, userId: string): Promise<Session | null> {
    return this.db.session.findFirst({ where: { id, userId, expiresAt: { gt: new Date() } } });
  }

  async findByRefreshHash(refreshTokenHash: string): Promise<Session | null> {
    return this.db.session.findFirst({ where: { refreshTokenHash, expiresAt: { gt: new Date() } } });
  }

  async findByPreviousRefreshHash(previousRefreshTokenHash: string): Promise<Session | null> {
    return this.db.session.findFirst({ where: { previousRefreshTokenHash } });
  }

  async rotate(id: string, previousHash: string, nextHash: string, expiresAt: Date): Promise<boolean> {
    const result = await this.db.session.updateMany({
      where: { id, refreshTokenHash: previousHash },
      data: { refreshTokenHash: nextHash, previousRefreshTokenHash: previousHash, expiresAt },
    });
    return result.count === 1;
  }

  async end(id: string): Promise<void> {
    await this.db.session.deleteMany({ where: { id } });
  }

  async endAllForUser(userId: string): Promise<void> {
    await this.db.session.deleteMany({ where: { userId } });
  }
}
