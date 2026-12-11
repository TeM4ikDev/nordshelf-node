import { INestApplication } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import request from 'supertest';
import { Test } from '@nestjs/testing';
import { AppModule } from '@/app.module';
import { configureApp } from '@/app.setup';
import { PrismaService } from '@/prisma/prisma.service';
import { MailService, OutgoingMail } from '@/mail/mail.service';
import { PAYMENT_GATEWAY } from '@/payments/payment-gateway.interface';
import { FakePaymentGateway } from './fake-gateway';

export class MailOutbox {
  readonly sent: OutgoingMail[] = [];

  async send(mail: OutgoingMail): Promise<void> {
    this.sent.push(mail);
  }

  async trySend(mail: OutgoingMail): Promise<boolean> {
    this.sent.push(mail);
    return true;
  }

  lastTo(email: string): OutgoingMail | undefined {
    return [...this.sent].reverse().find((mail) => mail.to === email);
  }

  verificationFor(email: string): OutgoingMail | undefined {
    return [...this.sent].reverse().find((mail) => mail.to === email && mail.subject === 'Confirm your email');
  }
}

export interface TestContext {
  app: INestApplication;
  db: PrismaService;
  mail: MailOutbox;
  gateway: FakePaymentGateway;
}

export const createTestApp = async (): Promise<TestContext> => {
  const mail = new MailOutbox();
  const gateway = new FakePaymentGateway();
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(MailService)
    .useValue(mail)
    .overrideProvider(PAYMENT_GATEWAY)
    .useValue(gateway)
    .compile();

  const app = moduleRef.createNestApplication({ rawBody: true, logger: false });
  configureApp(app);
  await app.init();

  return { app, db: app.get(PrismaService), mail, gateway };
};

export const PASSWORD = 'correct-horse-battery';

export const createUser = async (
  ctx: TestContext,
  role: UserRole = UserRole.USER,
): Promise<{ id: string; email: string; accessToken: string }> => {
  const email = `u${Date.now()}${Math.floor(Math.random() * 1e6)}@example.test`;
  const hash = await bcrypt.hash(PASSWORD, 4);
  const user = await ctx.db.user.create({
    data: { name: 'Tester', email, passwordHash: hash, role, emailVerifiedAt: new Date() },
  });
  const response = await request(ctx.app.getHttpServer()).post('/api/auth/login').send({ email, password: PASSWORD });
  return { id: user.id, email, accessToken: response.body.accessToken as string };
};
