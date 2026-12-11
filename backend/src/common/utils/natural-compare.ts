const DIGITS = /(\d+)/;

export const naturalCompare = (left: string, right: string): number => {
  const a = left.toLowerCase().split(DIGITS);
  const b = right.toLowerCase().split(DIGITS);
  const length = Math.min(a.length, b.length);
  for (let index = 0; index < length; index += 1) {
    if (a[index] === b[index]) {
      continue;
    }
    const first = Number(a[index]);
    const second = Number(b[index]);
    if (index % 2 === 1 && Number.isFinite(first) && Number.isFinite(second)) {
      return first - second;
    }
    return a[index] < b[index] ? -1 : 1;
  }
  return a.length - b.length;
};
