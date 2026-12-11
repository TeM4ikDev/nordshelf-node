import { ClsPluginTransactional } from '@nestjs-cls/transactional';
import { TransactionalAdapterPrisma } from '@nestjs-cls/transactional-adapter-prisma';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerModule } from '@nestjs/throttler';
import { ClsModule } from 'nestjs-cls';
import { AnalyticsModule } from './analytics/analytics.module';
import { AttributesModule } from './attributes/attributes.module';
import { AuthModule } from './auth/auth.module';
import { CategoriesModule } from './categories/categories.module';
import { AppConfigModule } from './config/app-config.module';
import { validateEnv } from './config/env.validation';
import { HealthModule } from './health/health.module';
import { MailModule } from './mail/mail.module';
import { NotificationsModule } from './notifications/notifications.module';
import { OrdersModule } from './orders/orders.module';
import { PaymentsModule } from './payments/payments.module';
import { PrismaModule } from './prisma/prisma.module';
import { PrismaService } from './prisma/prisma.service';
import { TRANSACTION_TIMEOUT_MS } from './prisma/transaction';
import { ProductsModule } from './products/products.module';
import { SearchModule } from './search/search.module';
import { SessionsModule } from './sessions/sessions.module';
import { StockModule } from './stock/stock.module';
import { UsersModule } from './users/users.module';

const DEFAULT_WINDOW_MS = 60_000;
const DEFAULT_LIMIT = 120;

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: [`.env.${process.env.NODE_ENV || 'development'}`, '.env'], validate: validateEnv }),
    ClsModule.forRoot({
      global: true,
      plugins: [
        new ClsPluginTransactional({
          imports: [PrismaModule],
          adapter: new TransactionalAdapterPrisma({
            prismaInjectionToken: PrismaService,
            defaultTxOptions: { timeout: TRANSACTION_TIMEOUT_MS },
          }),
          enableTransactionProxy: true,
        }),
      ],
    }),
    ThrottlerModule.forRoot({
      throttlers: [{ ttl: DEFAULT_WINDOW_MS, limit: DEFAULT_LIMIT }],
      skipIf: () => process.env.DISABLE_RATE_LIMIT === 'true',
    }),
    ScheduleModule.forRoot(),
    EventEmitterModule.forRoot(),
    AppConfigModule,
    PrismaModule,
    MailModule,
    HealthModule,
    SessionsModule,
    UsersModule,
    AuthModule,
    AttributesModule,
    CategoriesModule,
    ProductsModule,
    StockModule,
    PaymentsModule,
    OrdersModule,
    SearchModule,
    NotificationsModule,
    AnalyticsModule,
  ],
})
export class AppModule {}
