import { InjectTransaction, Transactional } from '@nestjs-cls/transactional';
import { Injectable } from '@nestjs/common';
import { Prisma, User, UserRole } from '@prisma/client';
import { Tx } from '@/prisma/transaction';
import { SessionsService } from '@/sessions/sessions.service';
import { OwnRoleChangeException, SelfBanException, UserNotFoundException } from './exceptions/user.exceptions';

export interface NewUser {
  name: string;
  email: string;
  phone: string | null;
  passwordHash: string;
  verificationToken: string | null;
}

export interface AdminUserUpdate {
  name: string;
  phone: string | null;
  role: UserRole;
  banned: boolean;
}

export interface UserListQuery {
  page: number;
  perPage: number;
  search: string | null;
}

@Injectable()
export class UsersService {
  constructor(
    @InjectTransaction() private readonly db: Tx,
    private readonly sessions: SessionsService,
  ) {}

  async findById(id: string): Promise<User | null> {
    return this.db.user.findFirst({ where: { id, deletedAt: null } });
  }

  async getById(id: string): Promise<User> {
    const user = await this.findById(id);
    if (!user) {
      throw new UserNotFoundException();
    }
    return user;
  }

  async findByEmail(email: string): Promise<User | null> {
    return this.db.user.findFirst({ where: { email, deletedAt: null } });
  }

  async emailExists(email: string): Promise<boolean> {
    return (await this.db.user.count({ where: { email } })) > 0;
  }

  async findByVerificationToken(token: string): Promise<User | null> {
    return this.db.user.findFirst({ where: { verificationToken: token, deletedAt: null } });
  }

  async create(data: NewUser): Promise<User> {
    return this.db.user.create({ data });
  }

  async markEmailVerified(id: string): Promise<User> {
    return this.db.user.update({ where: { id }, data: { emailVerifiedAt: new Date(), verificationToken: null } });
  }

  async updateProfile(id: string, changes: { name: string; phone: string | null }): Promise<User> {
    return this.db.user.update({ where: { id }, data: changes });
  }

  async updatePassword(id: string, passwordHash: string): Promise<User> {
    return this.db.user.update({ where: { id }, data: { passwordHash } });
  }

  async softDelete(id: string): Promise<void> {
    await this.db.user.update({ where: { id }, data: { deletedAt: new Date() } });
  }

  async list(query: UserListQuery): Promise<{ items: User[]; total: number }> {
    const where = this.searchFilter(query.search);
    const [items, total] = await Promise.all([
      this.db.user.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (query.page - 1) * query.perPage, take: query.perPage }),
      this.db.user.count({ where }),
    ]);
    return { items, total };
  }

  async findIncludingDeleted(id: string): Promise<User> {
    const user = await this.db.user.findUnique({ where: { id } });
    if (!user) {
      throw new UserNotFoundException();
    }
    return user;
  }

  @Transactional()
  async update(actorId: string, id: string, update: AdminUserUpdate): Promise<User> {
    const target = await this.findIncludingDeleted(id);
    if (target.role !== update.role) {
      this.assertNotOwnRole(actorId, id);
    }
    if (target.banned !== update.banned) {
      this.assertNotSelfBan(actorId, id, update.banned);
    }

    const updated = await this.db.user.update({
      where: { id },
      data: { name: update.name, phone: update.phone, role: update.role, banned: update.banned },
    });
    if (target.role !== update.role || target.banned !== update.banned) {
      await this.sessions.endAllForUser(id);
    }
    return updated;
  }

  @Transactional()
  async setBanned(actorId: string, id: string, banned: boolean): Promise<User> {
    await this.findIncludingDeleted(id);
    this.assertNotSelfBan(actorId, id, banned);
    const updated = await this.db.user.update({ where: { id }, data: { banned } });
    await this.sessions.endAllForUser(id);
    return updated;
  }

  @Transactional()
  async setRole(actorId: string, id: string, role: UserRole): Promise<User> {
    await this.findIncludingDeleted(id);
    this.assertNotOwnRole(actorId, id);
    const updated = await this.db.user.update({ where: { id }, data: { role } });
    await this.sessions.endAllForUser(id);
    return updated;
  }

  private searchFilter(search: string | null): Prisma.UserWhereInput {
    if (!search) {
      return {};
    }
    return {
      OR: [
        { name: { contains: search, mode: 'insensitive' } },
        { email: { contains: search, mode: 'insensitive' } },
        { phone: { contains: search } },
      ],
    };
  }

  private assertNotOwnRole(actorId: string, id: string): void {
    if (actorId === id) {
      throw new OwnRoleChangeException();
    }
  }

  private assertNotSelfBan(actorId: string, id: string, banned: boolean): void {
    if (banned && actorId === id) {
      throw new SelfBanException();
    }
  }
}
