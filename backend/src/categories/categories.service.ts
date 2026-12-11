import { InjectTransaction } from '@nestjs-cls/transactional';
import { Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Category, ProductAttributeValue } from '@prisma/client';
import { AttributesService } from '@/attributes/attributes.service';
import { Tx } from '@/prisma/transaction';
import { CATEGORY_DELETING_EVENT, CategoryDeletingEvent } from './events/category.events';
import { AttributeValueCount, CategoryAttributeEntity, CategoryNode } from './entities/category.entities';
import { CategoryCycleException, CategoryNotFoundException, CategorySlugTakenException } from './exceptions/category.exceptions';

export interface CategoryInput {
  parentId: number | null;
  name: string;
  slug: string;
  position: number | null;
}

@Injectable()
export class CategoriesService {
  constructor(
    @InjectTransaction() private readonly db: Tx,
    private readonly attributes: AttributesService,
    private readonly events: EventEmitter2,
  ) {}

  async findAll(): Promise<Category[]> {
    return this.db.category.findMany({ orderBy: [{ position: 'asc' }, { id: 'asc' }] });
  }

  async getById(id: number): Promise<Category> {
    const category = await this.db.category.findUnique({ where: { id } });
    if (!category) {
      throw new CategoryNotFoundException();
    }
    return category;
  }

  async tree(): Promise<CategoryNode[]> {
    const nodes = new Map<number, CategoryNode>((await this.findAll()).map((record) => [record.id, { ...record, children: [] }]));
    const roots: CategoryNode[] = [];
    for (const node of nodes.values()) {
      const parent = node.parentId === null ? undefined : nodes.get(node.parentId);
      if (parent) {
        parent.children.push(node);
      } else {
        roots.push(node);
      }
    }
    return roots;
  }

  async create(input: CategoryInput): Promise<Category> {
    await this.assertSlugFree(input.slug, null);
    if (input.parentId !== null) {
      await this.getById(input.parentId);
    }
    return this.db.category.create({
      data: { parentId: input.parentId, name: input.name, slug: input.slug, position: input.position ?? 0 },
    });
  }

  async update(id: number, input: CategoryInput): Promise<Category> {
    await this.getById(id);
    await this.assertSlugFree(input.slug, id);
    if (input.parentId !== null) {
      await this.getById(input.parentId);
      if ((await this.subtreeIds(id)).includes(input.parentId)) {
        throw new CategoryCycleException();
      }
    }
    return this.db.category.update({
      where: { id },
      data: {
        parentId: input.parentId,
        name: input.name,
        slug: input.slug,
        ...(input.position === null ? {} : { position: input.position }),
      },
    });
  }

  async delete(id: number): Promise<void> {
    await this.getById(id);
    const subtree = await this.subtreeIds(id);
    await this.events.emitAsync(CATEGORY_DELETING_EVENT, { categoryIds: subtree } satisfies CategoryDeletingEvent);
    await this.db.category.delete({ where: { id } });
  }

  async subtreeIds(id: number): Promise<number[]> {
    const all = await this.findAll();
    const ids = [id];
    for (let index = 0; index < ids.length; index += 1) {
      for (const category of all) {
        if (category.parentId === ids[index] && !ids.includes(category.id)) {
          ids.push(category.id);
        }
      }
    }
    return ids;
  }

  async listAttributes(categoryId: number): Promise<CategoryAttributeEntity[]> {
    const rows = await this.db.categoryAttribute.findMany({
      where: { categoryId },
      orderBy: [{ position: 'asc' }, { id: 'asc' }],
      include: { attribute: { include: { options: { orderBy: [{ position: 'asc' }, { id: 'asc' }] } } } },
    });
    return rows.map((row) => ({
      attributeId: row.attributeId,
      code: row.attribute.code,
      name: row.attribute.name,
      type: row.attribute.type,
      options: row.attribute.options.map((option) => ({ id: option.id, value: option.value })),
      isRequired: row.isRequired,
      position: row.position,
    }));
  }

  async listAttributesOf(categoryId: number): Promise<CategoryAttributeEntity[]> {
    await this.getById(categoryId);
    return this.listAttributes(categoryId);
  }

  async assignAttribute(categoryId: number, attributeId: number, isRequired: boolean, position: number): Promise<void> {
    await this.getById(categoryId);
    await this.attributes.getById(attributeId);
    await this.db.categoryAttribute.upsert({
      where: { categoryId_attributeId: { categoryId, attributeId } },
      create: { categoryId, attributeId, isRequired, position },
      update: { isRequired, position },
    });
  }

  async attributeValues(categoryId: number): Promise<AttributeValueCount[]> {
    await this.getById(categoryId);
    const rows = await this.db.productAttributeValue.findMany({
      where: { product: { categoryId: { in: await this.subtreeIds(categoryId) }, deletedAt: null } },
      include: { attribute: true, option: true },
    });

    const byCode = new Map<string, { name: string; counts: Map<string, number> }>();
    for (const row of rows) {
      const value = this.displayValue(row, row.option?.value ?? null);
      if (value === null) {
        continue;
      }
      const entry = byCode.get(row.attribute.code) ?? { name: row.attribute.name, counts: new Map<string, number>() };
      entry.counts.set(value, (entry.counts.get(value) ?? 0) + 1);
      byCode.set(row.attribute.code, entry);
    }

    return [...byCode.entries()].map(([code, entry]) => ({
      code,
      name: entry.name,
      values: [...entry.counts.entries()].map(([value, count]) => ({ value, count })).sort((a, b) => a.value.localeCompare(b.value)),
    }));
  }

  private async assertSlugFree(slug: string, exceptId: number | null): Promise<void> {
    const taken = await this.db.category.count({ where: { slug, ...(exceptId === null ? {} : { id: { not: exceptId } }) } });
    if (taken > 0) {
      throw new CategorySlugTakenException(slug);
    }
  }

  private displayValue(row: ProductAttributeValue, optionValue: string | null): string | null {
    if (optionValue !== null) {
      return optionValue;
    }
    if (row.valueString !== null) {
      return row.valueString;
    }
    if (row.valueNumber !== null) {
      return row.valueNumber.toString();
    }
    return row.valueBool === null ? null : String(row.valueBool);
  }
}
