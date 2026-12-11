import { Injectable } from '@nestjs/common';
import { AttributeType } from '@prisma/client';
import { CategoryAttributeEntity } from '@/categories/entities/category.entities';
import { ResolvedAttributeValue } from './entities/product.entities';
import {
  InvalidAttributeValueException,
  RequiredAttributeMissingException,
  UnknownAttributeOptionException,
} from './exceptions/product.exceptions';

const EMPTY: Omit<ResolvedAttributeValue, 'attributeId'> = { valueString: null, valueNumber: null, valueBool: null, optionId: null };

@Injectable()
export class AttributeValueResolver {
  resolve(attributes: CategoryAttributeEntity[], input: Record<string, unknown>): ResolvedAttributeValue[] {
    const provided = Object.entries(input).filter(([, value]) => value !== null && value !== undefined);
    const providedCodes = new Set(provided.map(([code]) => code));

    for (const attribute of attributes) {
      if (attribute.isRequired && !providedCodes.has(attribute.code)) {
        throw new RequiredAttributeMissingException(attribute.code);
      }
    }

    const byCode = new Map(attributes.map((attribute) => [attribute.code, attribute]));
    const resolved: ResolvedAttributeValue[] = [];
    for (const [code, value] of provided) {
      const attribute = byCode.get(code);
      if (attribute) {
        resolved.push(this.resolveOne(attribute, value));
      }
    }
    return resolved;
  }

  private resolveOne(attribute: CategoryAttributeEntity, value: unknown): ResolvedAttributeValue {
    const base = { ...EMPTY, attributeId: attribute.attributeId };
    switch (attribute.type) {
      case AttributeType.string:
        if (typeof value !== 'string' || value.trim() === '') {
          throw new InvalidAttributeValueException(attribute.code, 'a non-empty text');
        }
        return { ...base, valueString: value };
      case AttributeType.number: {
        const numeric = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
        if (typeof numeric !== 'number' || !Number.isFinite(numeric)) {
          throw new InvalidAttributeValueException(attribute.code, 'a number');
        }
        return { ...base, valueNumber: numeric };
      }
      case AttributeType.bool:
        if (typeof value !== 'boolean') {
          throw new InvalidAttributeValueException(attribute.code, 'true or false');
        }
        return { ...base, valueBool: value };
      case AttributeType.enum: {
        const text = typeof value === 'string' || typeof value === 'number' ? String(value) : '';
        const option = attribute.options.find((candidate) => candidate.value === text);
        if (!option) {
          throw new UnknownAttributeOptionException(attribute.code, text);
        }
        return { ...base, optionId: option.id };
      }
    }
  }
}
