import { naturalCompare } from '@/common/utils/natural-compare';

describe('naturalCompare', () => {
  it('orders numbers inside text by value', () => {
    expect(['13 inch', '2 inch', '15 inch'].sort(naturalCompare)).toEqual(['2 inch', '13 inch', '15 inch']);
  });

  it('ignores case and keeps equal strings equal', () => {
    expect(naturalCompare('Black', 'black')).toBe(0);
    expect(['b', 'A', 'c'].sort(naturalCompare)).toEqual(['A', 'b', 'c']);
  });
});
