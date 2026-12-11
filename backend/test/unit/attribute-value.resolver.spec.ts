import { AttributeType } from '@prisma/client';
import { CategoryAttributeEntity } from '@/categories/entities/category.entities';
import { AttributeValueResolver } from '@/products/attribute-value.resolver';
import {
  InvalidAttributeValueException,
  RequiredAttributeMissingException,
  UnknownAttributeOptionException,
} from '@/products/exceptions/product.exceptions';

const attribute = (overrides: Partial<CategoryAttributeEntity>): CategoryAttributeEntity => ({
  attributeId: 1,
  code: 'color',
  name: 'Color',
  type: AttributeType.enum,
  options: [
    { id: 10, value: 'red' },
    { id: 11, value: 'blue' },
  ],
  isRequired: false,
  position: 0,
  ...overrides,
});

describe('AttributeValueResolver', () => {
  const resolver = new AttributeValueResolver();

  it('maps an enum value to its option id', () => {
    expect(resolver.resolve([attribute({})], { color: 'blue' })).toEqual([
      { attributeId: 1, valueString: null, valueNumber: null, valueBool: null, optionId: 11 },
    ]);
  });

  it('rejects an unknown option and a missing required value', () => {
    expect(() => resolver.resolve([attribute({})], { color: 'green' })).toThrow(UnknownAttributeOptionException);
    expect(() => resolver.resolve([attribute({ isRequired: true })], {})).toThrow(RequiredAttributeMissingException);
  });

  it('accepts numeric text for a number and refuses garbage', () => {
    const size = attribute({ code: 'size', type: AttributeType.number, options: [] });
    expect(resolver.resolve([size], { size: '13.5' })[0].valueNumber).toBe(13.5);
    expect(() => resolver.resolve([size], { size: 'big' })).toThrow(InvalidAttributeValueException);
  });

  it('requires a real boolean and a non-empty string', () => {
    const flag = attribute({ code: 'wireless', type: AttributeType.bool, options: [] });
    const text = attribute({ code: 'note', type: AttributeType.string, options: [] });
    expect(resolver.resolve([flag], { wireless: false })[0].valueBool).toBe(false);
    expect(() => resolver.resolve([flag], { wireless: 'yes' })).toThrow(InvalidAttributeValueException);
    expect(() => resolver.resolve([text], { note: '   ' })).toThrow(InvalidAttributeValueException);
  });

  it('ignores values for attributes that the category does not have', () => {
    expect(resolver.resolve([attribute({})], { unknown: 'x' })).toEqual([]);
  });
});
