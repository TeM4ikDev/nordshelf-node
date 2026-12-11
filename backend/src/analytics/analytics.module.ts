import { Module } from '@nestjs/common';
import { AnalyticsController } from './analytics.controller';
import { AnalyticsQueriesService } from './analytics-queries.service';
import { ReportsService } from './reports.service';

@Module({
  controllers: [AnalyticsController],
  providers: [AnalyticsQueriesService, ReportsService],
})
export class AnalyticsModule {}
