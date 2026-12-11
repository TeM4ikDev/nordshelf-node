import { UnprocessableEntityException } from '@nestjs/common';

export type ReportInterval = 'day' | 'week' | 'month';

export const REPORT_INTERVALS: readonly ReportInterval[] = ['day', 'week', 'month'];

export interface ReportPeriod {
  from: Date;
  until: Date;
  interval: ReportInterval;
  fromKey: string;
  toKey: string;
}

export class InvalidReportPeriodException extends UnprocessableEntityException {
  constructor() {
    super('The "from" date must not be later than the "to" date.');
  }
}

export class ReportPeriodTooLongException extends UnprocessableEntityException {
  constructor() {
    super('The period is too long for this interval.');
  }
}

const DEFAULT_DAYS = 30;
const MAX_BUCKETS = 750;
const MILLISECONDS_IN_DAY = 86_400_000;
const DATE_LENGTH = 10;

export const dayKey = (date: Date): string => date.toISOString().slice(0, DATE_LENGTH);

const startOfUtcDay = (date: Date): Date => new Date(`${dayKey(date)}T00:00:00.000Z`);

export const buildPeriod = (from: string | undefined, to: string | undefined, interval: ReportInterval): ReportPeriod => {
  const today = startOfUtcDay(new Date());
  const end = to ? new Date(`${to}T00:00:00.000Z`) : today;
  const start = from ? new Date(`${from}T00:00:00.000Z`) : new Date(end.getTime() - (DEFAULT_DAYS - 1) * MILLISECONDS_IN_DAY);
  if (start.getTime() > end.getTime()) {
    throw new InvalidReportPeriodException();
  }
  return { from: start, until: new Date(end.getTime() + MILLISECONDS_IN_DAY), interval, fromKey: dayKey(start), toKey: dayKey(end) };
};

const alignedStart = (period: ReportPeriod): Date => {
  const start = new Date(period.from);
  if (period.interval === 'week') {
    const weekday = (start.getUTCDay() + 6) % 7;
    start.setUTCDate(start.getUTCDate() - weekday);
  }
  if (period.interval === 'month') {
    start.setUTCDate(1);
  }
  return start;
};

const nextBucket = (start: Date, interval: ReportInterval): Date => {
  const next = new Date(start);
  if (interval === 'day') {
    next.setUTCDate(next.getUTCDate() + 1);
  } else if (interval === 'week') {
    next.setUTCDate(next.getUTCDate() + 7);
  } else {
    next.setUTCMonth(next.getUTCMonth() + 1);
  }
  return next;
};

export const bucketKeys = (period: ReportPeriod): string[] => {
  const keys: string[] = [];
  for (let start = alignedStart(period); start.getTime() < period.until.getTime(); start = nextBucket(start, period.interval)) {
    if (keys.length === MAX_BUCKETS) {
      throw new ReportPeriodTooLongException();
    }
    keys.push(dayKey(start));
  }
  return keys;
};
