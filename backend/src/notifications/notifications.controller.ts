import { ApiOkResponse } from '@nestjs/swagger';
import { Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { Auth } from '@/common/decorators/auth.decorator';
import { PaginationQueryDto } from '@/common/dto/pagination-query.dto';
import { NotificationListResponseDto, NotificationResponseDto } from './dto/notification-response.dto';
import { NotificationsService } from './notifications.service';

@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @ApiOkResponse({ type: NotificationListResponseDto })
  @Get()
  @Auth(UserRole.ADMIN, UserRole.ANALYST)
  async list(@Query() query: PaginationQueryDto): Promise<NotificationListResponseDto> {
    const list = await this.notifications.list(query.page, query.perPage);
    return { data: list.items.map((item) => NotificationResponseDto.from(item)), total: list.total };
  }

  @ApiOkResponse({ type: NotificationResponseDto })
  @Get(':id')
  @Auth(UserRole.ADMIN, UserRole.ANALYST)
  async show(@Param('id', ParseUUIDPipe) id: string): Promise<NotificationResponseDto> {
    return NotificationResponseDto.from(await this.notifications.getById(id));
  }

  @ApiOkResponse({ type: NotificationResponseDto })
  @Post(':id/replay')
  @HttpCode(200)
  @Auth(UserRole.ADMIN)
  async replay(@Param('id', ParseUUIDPipe) id: string): Promise<NotificationResponseDto> {
    return NotificationResponseDto.from(await this.notifications.replay(id));
  }
}
