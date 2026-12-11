import { bucketKeys, buildPeriod, InvalidReportPeriodException, ReportPeriodTooLongException } from '@/analytics/report-period';

describe('report period', () => {
  it('builds a daily bucket for every day including both ends', () => {
    const period = buildPeriod('2020-03-02', '2020-03-08', 'day');
    expect(bucketKeys(period)).toEqual(['2020-03-02', '2020-03-03', '2020-03-04', '2020-03-05', '2020-03-06', '2020-03-07', '2020-03-08']);
  });

  it('aligns weeks to Monday and months to the first day', () => {
    expect(bucketKeys(buildPeriod('2020-03-04', '2020-03-18', 'week'))).toEqual(['2020-03-02', '2020-03-09', '2020-03-16']);
    expect(bucketKeys(buildPeriod('2020-01-15', '2020-03-02', 'month'))).toEqual(['2020-01-01', '2020-02-01', '2020-03-01']);
  });

  it('rejects a reversed period', () => {
    expect(() => buildPeriod('2020-03-08', '2020-03-02', 'day')).toThrow(InvalidReportPeriodException);
  });

  it('rejects a period with too many buckets', () => {
    expect(() => bucketKeys(buildPeriod('1990-01-01', '2020-01-01', 'day'))).toThrow(ReportPeriodTooLongException);
  });
});
