import { InjectTransaction } from '@nestjs-cls/transactional';
import { Injectable } from '@nestjs/common';
import { Notification, NotificationStatus, Prisma } from '@prisma/client';
import { NotificationEventName, OrderNotice, UserNotice } from '@/common/events/notification-events';
import { MailService } from '@/mail/mail.service';
import { Tx } from '@/prisma/transaction';
import { NotificationNotFoundException } from './exceptions/notification.exceptions';
import { renderMail } from './notification.templates';

const MAX_ATTEMPTS = 3;
const RETRY_DELAYS_SECONDS = [60, 300, 900];
const RETRY_BATCH = 50;
const MILLISECONDS_IN_SECOND = 1000;

export interface PendingNotification {
  id: string;
}

const STALE_PENDING_SECONDS = 30;

@Injectable()
export class NotificationsService {
  constructor(
    @InjectTransaction() private readonly db: Tx,
    private readonly mail: MailService,
  ) {}

  async enqueue(event: NotificationEventName, payload: UserNotice | OrderNotice): Promise<PendingNotification> {
    const created = await this.db.notification.create({
      data: { event, recipient: payload.email, payload: { ...payload } as Prisma.InputJsonValue },
    });
    return { id: created.id };
  }

  async dispatch(pending: PendingNotification[]): Promise<void> {
    for (const { id } of pending) {
      const notification = await this.db.notification.findUnique({ where: { id } });
      if (notification && (notification.status === NotificationStatus.pending || notification.status === NotificationStatus.retrying)) {
        await this.attempt(notification);
      }
    }
  }

  async notify(event: NotificationEventName, recipient: string, payload: Record<string, unknown>): Promise<Notification> {
    const created = await this.db.notification.create({ data: { event, recipient, payload: payload as Prisma.InputJsonValue } });
    return this.attempt(created);
  }

  async list(page: number, perPage: number): Promise<{ items: Notification[]; total: number }> {
    const [items, total] = await Promise.all([
      this.db.notification.findMany({ orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], skip: (page - 1) * perPage, take: perPage }),
      this.db.notification.count(),
    ]);
    return { items, total };
  }

  async getById(id: string): Promise<Notification> {
    const notification = await this.db.notification.findUnique({ where: { id } });
    if (!notification) {
      throw new NotificationNotFoundException();
    }
    return notification;
  }

  async replay(id: string): Promise<Notification> {
    const notification = await this.getById(id);
    return this.attempt({ ...notification, attempts: 0 });
  }

  async retryDue(): Promise<number> {
    const due = await this.db.notification.findMany({
      where: {
        OR: [
          { status: NotificationStatus.retrying, nextAttemptAt: { lte: new Date() } },
          { status: NotificationStatus.pending, createdAt: { lt: new Date(Date.now() - STALE_PENDING_SECONDS * MILLISECONDS_IN_SECOND) } },
        ],
      },
      orderBy: { createdAt: 'asc' },
      take: RETRY_BATCH,
    });
    for (const notification of due) {
      await this.attempt(notification);
    }
    return due.length;
  }

  private async attempt(notification: Notification): Promise<Notification> {
    const rendered = renderMail(notification.event as NotificationEventName, notification.payload as Record<string, unknown>);
    const attempts = notification.attempts + 1;
    try {
      await this.mail.send({ to: notification.recipient, subject: rendered.subject, text: rendered.text });
      return await this.db.notification.update({
        where: { id: notification.id },
        data: { status: NotificationStatus.sent, attempts, error: null, nextAttemptAt: null, sentAt: new Date() },
      });
    } catch (error) {
      const exhausted = attempts >= MAX_ATTEMPTS;
      const delay = RETRY_DELAYS_SECONDS[Math.min(attempts - 1, RETRY_DELAYS_SECONDS.length - 1)];
      return this.db.notification.update({
        where: { id: notification.id },
        data: {
          status: exhausted ? NotificationStatus.failed : NotificationStatus.retrying,
          attempts,
          error: error instanceof Error ? error.message : String(error),
          nextAttemptAt: exhausted ? null : new Date(Date.now() + delay * MILLISECONDS_IN_SECOND),
          sentAt: null,
        },
      });
    }
  }
}
