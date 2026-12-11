import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { NotificationsService } from './notifications.service';

@Injectable()
export class NotificationsTasks {
  private readonly logger = new Logger(NotificationsTasks.name);

  constructor(private readonly notifications: NotificationsService) {}

  @Cron(CronExpression.EVERY_MINUTE)
  async retry(): Promise<void> {
    try {
      const retried = await this.notifications.retryDue();
      if (retried > 0) {
        this.logger.log(`retried notifications: ${retried}`);
      }
    } catch (error) {
      this.logger.error(`retrying notifications failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
}
