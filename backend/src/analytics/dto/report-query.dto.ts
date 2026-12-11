import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsIn, IsInt, IsOptional, Matches, Max, Min } from 'class-validator';
import { REPORT_INTERVALS, ReportInterval } from '../report-period';

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const MAX_LIMIT = 100;
const DEFAULT_LIMIT = 10;

const toOptionalInt = ({ value }: { value: unknown }): unknown => (value === undefined || value === '' ? undefined : Number(value));

export class ReportQueryDto {
  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @Matches(DATE_PATTERN, { message: 'The date must look like YYYY-MM-DD.' })
  from?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @Matches(DATE_PATTERN, { message: 'The date must look like YYYY-MM-DD.' })
  to?: string;

  @ApiProperty({ enum: REPORT_INTERVALS, required: false })
  @IsOptional()
  @IsIn(REPORT_INTERVALS)
  interval: ReportInterval = 'day';

  @ApiProperty({ type: Number, required: false })
  @Transform(toOptionalInt)
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(MAX_LIMIT)
  limit: number = DEFAULT_LIMIT;
}
