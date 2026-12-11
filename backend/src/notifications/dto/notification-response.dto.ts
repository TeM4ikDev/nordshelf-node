import { NotificationStatus } from '@prisma/client';
import { ApiProperty } from '@nestjs/swagger';
import { Notification } from '@prisma/client';

export class NotificationResponseDto {
  @ApiProperty({ type: String })
  id: string;
  @ApiProperty({ type: String })
  event: string;
  @ApiProperty({ type: String })
  channel: string;
  @ApiProperty({ type: String })
  recipient: string;
  @ApiProperty({ type: Object })
  payload: Record<string, unknown>;
  @ApiProperty({ enum: NotificationStatus })
  status: NotificationStatus;
  @ApiProperty({ type: Number })
  attempts: number;
  @ApiProperty({ type: String })
  createdAt: string;
  @ApiProperty({ type: String })
  updatedAt: string;
  @ApiProperty({ type: String, nullable: true })
  sentAt: string | null;

  static from(notification: Notification): NotificationResponseDto {
    return {
      id: notification.id,
      event: notification.event,
      channel: notification.channel,
      recipient: notification.recipient,
      payload: notification.payload as Record<string, unknown>,
      status: notification.status,
      attempts: notification.attempts,
      createdAt: notification.createdAt.toISOString(),
      updatedAt: notification.updatedAt.toISOString(),
      sentAt: notification.sentAt?.toISOString() ?? null,
    };
  }
}

export class NotificationListResponseDto {
  @ApiProperty({ type: () => NotificationResponseDto, isArray: true })
  data: NotificationResponseDto[];
  @ApiProperty({ type: Number })
  total: number;
}
