import { UnprocessableEntityException } from '@nestjs/common';
import { SEARCH_SORTS, SearchRequest, SearchSort } from './entities/search.entities';

const DEFAULT_PER_PAGE = 20;
const MAX_PER_PAGE = 100;
const MAX_RESULT_WINDOW = 10_000;
const MAX_QUERY_LENGTH = 100;
const MAX_CATEGORIES = 50;
const MAX_ATTRIBUTES = 20;
const MAX_ATTRIBUTE_VALUES = 50;
const MAX_VALUE_LENGTH = 255;
const VALIDATION_MESSAGE = 'The given data was invalid.';

type RawQuery = Record<string, unknown>;

const asList = (value: unknown): string[] => {
  if (value === undefined || value === null) {
    return [];
  }
  return (Array.isArray(value) ? value : [value])
    .flatMap((entry) => (typeof entry === 'string' ? entry.split(',') : []))
    .map((entry) => entry.trim())
    .filter((entry) => entry !== '');
};

const asText = (value: unknown): string => (typeof value === 'string' ? value : '');

export const parseSearchQuery = (raw: RawQuery): SearchRequest => {
  const errors: Record<string, string[]> = {};
  const add = (field: string, message: string): void => {
    errors[field] = [...(errors[field] ?? []), message];
  };

  const query = asText(raw.q).trim();
  if ([...query].length > MAX_QUERY_LENGTH) {
    add('q', 'The q field is too long.');
  }

  const categoryIds = [...asList(raw.categoryIds), ...asList(raw.categoryId)].map(Number);
  if (categoryIds.some((id) => !Number.isInteger(id) || id < 1)) {
    add('categoryIds', 'Category ids must be positive integers.');
  }
  if (categoryIds.length > MAX_CATEGORIES) {
    add('categoryIds', 'Too many categories.');
  }

  const amount = (field: string): number | null => {
    const value = asText(raw[field]).trim();
    if (value === '') {
      return null;
    }
    const parsed = Number(value);
    if (!Number.isInteger(parsed) || parsed < 0) {
      add(field, `The ${field} field must be a non-negative integer.`);
      return null;
    }
    return parsed;
  };
  const minPrice = amount('minPrice');
  const maxPrice = amount('maxPrice');
  if (minPrice !== null && maxPrice !== null && minPrice > maxPrice) {
    add('minPrice', 'The minPrice field must not exceed maxPrice.');
  }

  const stockText = asText(raw.inStock).trim().toLowerCase();
  let inStock: boolean | null = null;
  if (stockText !== '') {
    if (['1', 'true'].includes(stockText)) {
      inStock = true;
    } else if (['0', 'false'].includes(stockText)) {
      inStock = false;
    } else {
      add('inStock', 'The inStock field must be 1, 0, true or false.');
    }
  }

  const sortText = asText(raw.sort).trim();
  let sort: SearchSort | null = null;
  if (sortText !== '') {
    if ((SEARCH_SORTS as readonly string[]).includes(sortText)) {
      sort = sortText as SearchSort;
    } else {
      add('sort', 'The sort field is not supported.');
    }
  }

  const attributes: Record<string, string[]> = {};
  const rawAttributes = raw.attr;
  if (rawAttributes && typeof rawAttributes === 'object' && !Array.isArray(rawAttributes)) {
    for (const [code, value] of Object.entries(rawAttributes as RawQuery)) {
      const values = (Array.isArray(value) ? value : [value]).filter((entry): entry is string => typeof entry === 'string' && entry !== '');
      if (values.some((entry) => [...entry].length > MAX_VALUE_LENGTH) || values.length > MAX_ATTRIBUTE_VALUES) {
        add('attr', 'Too many or too long attribute values.');
        continue;
      }
      if (values.length > 0) {
        attributes[code] = values;
      }
    }
  }
  if (Object.keys(attributes).length > MAX_ATTRIBUTES) {
    add('attr', 'Too many attribute filters.');
  }

  const paging = (field: 'page' | 'perPage', fallback: number, max: number): number => {
    const text = asText(raw[field]).trim();
    if (text === '') {
      return fallback;
    }
    const parsed = Number(text);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > max) {
      add(field, `The ${field} field must be between 1 and ${max}.`);
      return fallback;
    }
    return parsed;
  };
  const perPage = paging('perPage', DEFAULT_PER_PAGE, MAX_PER_PAGE);
  const page = paging('page', 1, MAX_RESULT_WINDOW);
  if (page * perPage > MAX_RESULT_WINDOW + perPage) {
    add('page', 'The requested page is beyond the result window.');
  }

  if (Object.keys(errors).length > 0) {
    throw new UnprocessableEntityException({ message: VALIDATION_MESSAGE, errors });
  }

  return { query, categoryIds, minPrice, maxPrice, inStock, attributes, sort, page, perPage };
};
