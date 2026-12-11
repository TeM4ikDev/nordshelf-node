import { UnprocessableEntityException } from '@nestjs/common';
import { parseSearchQuery } from '@/search/search-query.parser';

describe('parseSearchQuery', () => {
  it('uses sensible defaults for an empty query', () => {
    expect(parseSearchQuery({})).toEqual({
      query: '',
      categoryIds: [],
      minPrice: null,
      maxPrice: null,
      inStock: null,
      attributes: {},
      sort: null,
      page: 1,
      perPage: 20,
    });
  });

  it('reads filters, attributes, sorting and paging', () => {
    const request = parseSearchQuery({
      q: '  laptop ',
      categoryIds: ['1', '2'],
      minPrice: '100',
      maxPrice: '500',
      inStock: '1',
      sort: 'price_asc',
      page: '2',
      perPage: '5',
      attr: { color: ['black', 'silver'], size: '13' },
    });

    expect(request).toMatchObject({
      query: 'laptop',
      categoryIds: [1, 2],
      minPrice: 100,
      maxPrice: 500,
      inStock: true,
      sort: 'price_asc',
      page: 2,
      perPage: 5,
      attributes: { color: ['black', 'silver'], size: ['13'] },
    });
  });

  it('collects every problem into one validation error', () => {
    try {
      parseSearchQuery({ sort: 'nonsense', minPrice: 'abc', perPage: '1000', inStock: 'maybe' });
      throw new Error('expected a validation error');
    } catch (error) {
      expect(error).toBeInstanceOf(UnprocessableEntityException);
      const body = (error as UnprocessableEntityException).getResponse() as { errors: Record<string, string[]> };
      expect(Object.keys(body.errors).sort()).toEqual(['inStock', 'minPrice', 'perPage', 'sort']);
    }
  });

  it('refuses a price range that is reversed', () => {
    expect(() => parseSearchQuery({ minPrice: '500', maxPrice: '100' })).toThrow(UnprocessableEntityException);
  });
});
