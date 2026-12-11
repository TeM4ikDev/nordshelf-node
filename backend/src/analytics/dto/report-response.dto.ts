import { REPORT_INTERVALS, ReportInterval } from '../report-period';
import { ApiProperty } from '@nestjs/swagger';
export class OrderFunnelDto {
  @ApiProperty({ type: Number })
  created: number;
  @ApiProperty({ type: Number })
  paid: number;
  @ApiProperty({ type: Number })
  completed: number;
  @ApiProperty({ type: Number })
  cancelled: number;
  @ApiProperty({ type: Number })
  paymentFailed: number;
  @ApiProperty({ type: Number })
  refunded: number;
}

export class OrderConversionDto {
  @ApiProperty({ type: Number, nullable: true })
  createdToPaid: number | null;
  @ApiProperty({ type: Number, nullable: true })
  paidToCompleted: number | null;
  @ApiProperty({ type: Number, nullable: true })
  createdToCompleted: number | null;
  @ApiProperty({ type: Number, nullable: true })
  createdToCancelled: number | null;
}

export class CurrencyRevenueDto {
  @ApiProperty({ type: String })
  currency: string;
  @ApiProperty({ type: Number })
  paidOrders: number;
  @ApiProperty({ type: Number })
  totalMinor: number;
  @ApiProperty({ type: Number })
  averageMinor: number;
  @ApiProperty({ type: Number })
  refundedOrders: number;
  @ApiProperty({ type: Number })
  refundedMinor: number;
  @ApiProperty({ type: Number })
  netMinor: number;
}

export class PeriodRevenueDto {
  @ApiProperty({ type: String })
  currency: string;
  @ApiProperty({ type: Number })
  totalMinor: number;
  @ApiProperty({ type: Number })
  refundedMinor: number;
}

export class OrderSeriesPointDto {
  @ApiProperty({ type: String })
  period: string;
  @ApiProperty({ type: Number })
  created: number;
  @ApiProperty({ type: Number })
  paid: number;
  @ApiProperty({ type: Number })
  completed: number;
  @ApiProperty({ type: Number })
  cancelled: number;
  @ApiProperty({ type: Number })
  paymentFailed: number;
  @ApiProperty({ type: () => PeriodRevenueDto, isArray: true })
  revenue: PeriodRevenueDto[];
}

export class DeliverySpeedDto {
  @ApiProperty({ type: Number })
  shippedOrders: number;
  @ApiProperty({ type: Number, nullable: true })
  hoursToShip: number | null;
  @ApiProperty({ type: Number })
  deliveredOrders: number;
  @ApiProperty({ type: Number, nullable: true })
  hoursToDeliver: number | null;
}

export class OrderReportDto {
  @ApiProperty({ type: String })
  from: string;
  @ApiProperty({ type: String })
  to: string;
  @ApiProperty({ enum: REPORT_INTERVALS })
  interval: ReportInterval;
  @ApiProperty({ type: () => OrderFunnelDto })
  funnel: OrderFunnelDto;
  @ApiProperty({ type: () => OrderConversionDto })
  conversion: OrderConversionDto;
  @ApiProperty({ type: () => CurrencyRevenueDto, isArray: true })
  revenue: CurrencyRevenueDto[];
  @ApiProperty({ type: () => OrderSeriesPointDto, isArray: true })
  series: OrderSeriesPointDto[];
  @ApiProperty({ type: () => DeliverySpeedDto })
  delivery: DeliverySpeedDto;
}

export class UserSeriesPointDto {
  @ApiProperty({ type: String })
  period: string;
  @ApiProperty({ type: Number })
  registrations: number;
  @ApiProperty({ type: Number })
  usersTotal: number;
}

export class UserReportDto {
  @ApiProperty({ type: String })
  from: string;
  @ApiProperty({ type: String })
  to: string;
  @ApiProperty({ enum: REPORT_INTERVALS })
  interval: ReportInterval;
  @ApiProperty({ type: Number })
  registrations: number;
  @ApiProperty({ type: Number })
  usersTotal: number;
  @ApiProperty({ type: () => UserSeriesPointDto, isArray: true })
  series: UserSeriesPointDto[];
}

export class SearchSeriesPointDto {
  @ApiProperty({ type: String })
  period: string;
  @ApiProperty({ type: Number })
  searches: number;
  @ApiProperty({ type: Number })
  withoutResults: number;
}

export class QueryStatDto {
  @ApiProperty({ type: String })
  query: string;
  @ApiProperty({ type: Number })
  searches: number;
  @ApiProperty({ type: Number })
  averageResults: number;
}

export class SearchReportDto {
  @ApiProperty({ type: String })
  from: string;
  @ApiProperty({ type: String })
  to: string;
  @ApiProperty({ enum: REPORT_INTERVALS })
  interval: ReportInterval;
  @ApiProperty({ type: Number })
  searches: number;
  @ApiProperty({ type: Number })
  withoutResults: number;
  @ApiProperty({ type: Number, nullable: true })
  withoutResultsShare: number | null;
  @ApiProperty({ type: () => SearchSeriesPointDto, isArray: true })
  series: SearchSeriesPointDto[];
  @ApiProperty({ type: () => QueryStatDto, isArray: true })
  topQueries: QueryStatDto[];
  @ApiProperty({ type: () => QueryStatDto, isArray: true })
  queriesWithoutResults: QueryStatDto[];
}

export class TopProductDto {
  @ApiProperty({ type: Number })
  productId: number;
  @ApiProperty({ type: String })
  name: string;
  @ApiProperty({ type: String })
  currency: string;
  @ApiProperty({ type: Number })
  units: number;
  @ApiProperty({ type: Number })
  revenueMinor: number;
}

export class RunningOutProductDto {
  @ApiProperty({ type: Number })
  productId: number;
  @ApiProperty({ type: String })
  name: string;
  @ApiProperty({ type: Number })
  available: number;
  @ApiProperty({ type: Number })
  soldLastDays: number;
  @ApiProperty({ type: Number })
  daysLeft: number;
}

export class ProductReportDto {
  @ApiProperty({ type: String })
  from: string;
  @ApiProperty({ type: String })
  to: string;
  @ApiProperty({ enum: REPORT_INTERVALS })
  interval: ReportInterval;
  @ApiProperty({ type: () => TopProductDto, isArray: true })
  topProducts: TopProductDto[];
  @ApiProperty({ type: Number })
  salesWindowDays: number;
  @ApiProperty({ type: () => RunningOutProductDto, isArray: true })
  runningOut: RunningOutProductDto[];
}
