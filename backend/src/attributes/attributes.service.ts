import { InjectTransaction } from '@nestjs-cls/transactional';
import { Injectable } from '@nestjs/common';
import { Tx } from '@/prisma/transaction';
import { AttributeWithOptions, NewAttribute } from './entities/attribute.entities';
import { AttributeCodeTakenException, AttributeNotFoundException } from './exceptions/attribute.exceptions';

const WITH_OPTIONS = { options: { orderBy: [{ position: 'asc' as const }, { id: 'asc' as const }] } };

@Injectable()
export class AttributesService {
  constructor(@InjectTransaction() private readonly db: Tx) {}

  async list(): Promise<AttributeWithOptions[]> {
    return this.db.attribute.findMany({ orderBy: { id: 'asc' }, include: WITH_OPTIONS });
  }

  async getById(id: number): Promise<AttributeWithOptions> {
    const attribute = await this.db.attribute.findUnique({ where: { id }, include: WITH_OPTIONS });
    if (!attribute) {
      throw new AttributeNotFoundException();
    }
    return attribute;
  }

  async create(data: NewAttribute): Promise<AttributeWithOptions> {
    if ((await this.db.attribute.count({ where: { code: data.code } })) > 0) {
      throw new AttributeCodeTakenException(data.code);
    }
    return this.db.attribute.create({
      data: {
        code: data.code,
        name: data.name,
        type: data.type,
        options: { create: data.options.map((value, position) => ({ value, position })) },
      },
      include: WITH_OPTIONS,
    });
  }

  async rename(id: number, name: string): Promise<AttributeWithOptions> {
    await this.getById(id);
    return this.db.attribute.update({ where: { id }, data: { name }, include: WITH_OPTIONS });
  }

  async delete(id: number): Promise<void> {
    await this.getById(id);
    await this.db.attribute.delete({ where: { id } });
  }
}
