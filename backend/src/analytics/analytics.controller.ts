import { ApiOkResponse } from '@nestjs/swagger';
import { Controller, Get, Query } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { Auth } from '@/common/decorators/auth.decorator';
import { ReportQueryDto } from './dto/report-query.dto';
import { OrderReportDto, ProductReportDto, SearchReportDto, UserReportDto } from './dto/report-response.dto';
import { buildPeriod } from './report-period';
import { ReportsService } from './reports.service';

@Controller('analytics')
@Auth(UserRole.ADMIN, UserRole.ANALYST)
export class AnalyticsController {
  constructor(private readonly reports: ReportsService) {}

  @ApiOkResponse({ type: UserReportDto })
  @Get('users')
  async users(@Query() query: ReportQueryDto): Promise<UserReportDto> {
    return this.reports.users(buildPeriod(query.from, query.to, query.interval));
  }

  @ApiOkResponse({ type: OrderReportDto })
  @Get('orders')
  async orders(@Query() query: ReportQueryDto): Promise<OrderReportDto> {
    return this.reports.orders(buildPeriod(query.from, query.to, query.interval));
  }

  @ApiOkResponse({ type: SearchReportDto })
  @Get('search')
  async search(@Query() query: ReportQueryDto): Promise<SearchReportDto> {
    return this.reports.search(buildPeriod(query.from, query.to, query.interval), query.limit);
  }

  @ApiOkResponse({ type: ProductReportDto })
  @Get('products')
  async products(@Query() query: ReportQueryDto): Promise<ProductReportDto> {
    return this.reports.products(buildPeriod(query.from, query.to, query.interval), query.limit);
  }
}
