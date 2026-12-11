import { Module } from '@nestjs/common';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';
import { NotificationsTasks } from './notifications.tasks';

@Module({
  controllers: [NotificationsController],
  providers: [NotificationsService, NotificationsTasks],
  exports: [NotificationsService],
})
export class NotificationsModule {}
