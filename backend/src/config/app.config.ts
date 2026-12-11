import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export const MIN_JWT_SECRET_LENGTH = 32;

@Injectable()
export class AppConfig {
  readonly jwtSecret: string;
  readonly accessTtlSeconds: number;
  readonly refreshTtlSeconds: number;
  readonly clientUrl: string;
  readonly corsOrigins: string[];
  readonly smtpHost: string;
  readonly smtpPort: number;
  readonly smtpFrom: string;
  readonly smtpUser: string | undefined;
  readonly smtpPassword: string | undefined;
  readonly smtpSecure: boolean;
  readonly adminEmail: string | undefined;
  readonly adminPassword: string | undefined;
  readonly stripeSecretKey: string | undefined;
  readonly stripeWebhookSecret: string | undefined;
  readonly paymentWindowMinutes: number;
  readonly paymentMarginSeconds: number;
  readonly demoDelivery: boolean;
  readonly demoStageSeconds: number;

  constructor(config: ConfigService) {
    this.jwtSecret = config.getOrThrow<string>('JWT_SECRET');
    if (this.jwtSecret.length < MIN_JWT_SECRET_LENGTH) {
      throw new Error(`JWT_SECRET must be at least ${MIN_JWT_SECRET_LENGTH} characters long`);
    }
    this.accessTtlSeconds = Number(config.get('JWT_ACCESS_TTL_SECONDS') ?? 900);
    this.refreshTtlSeconds = Number(config.get('JWT_REFRESH_TTL_SECONDS') ?? 2_592_000);
    this.clientUrl = config.getOrThrow<string>('CLIENT_URL');
    this.corsOrigins = (config.get<string>('CORS_ORIGINS') ?? '')
      .split(',')
      .map((origin) => origin.trim())
      .filter((origin) => origin !== '');
    this.smtpHost = config.getOrThrow<string>('SMTP_HOST');
    this.smtpPort = Number(config.getOrThrow('SMTP_PORT'));
    this.smtpFrom = config.getOrThrow<string>('SMTP_FROM');
    this.smtpUser = config.get<string>('SMTP_USER') || undefined;
    this.smtpPassword = config.get<string>('SMTP_PASSWORD') || undefined;
    this.smtpSecure = config.get('SMTP_SECURE') === 'true';
    this.adminEmail = config.get<string>('ADMIN_EMAIL');
    this.adminPassword = config.get<string>('ADMIN_PASSWORD');
    this.stripeSecretKey = config.get<string>('STRIPE_SECRET_KEY') || undefined;
    this.stripeWebhookSecret = config.get<string>('STRIPE_WEBHOOK_SECRET') || undefined;
    this.paymentWindowMinutes = Number(config.get('ORDER_PAYMENT_WINDOW_MINUTES') ?? 30);
    this.paymentMarginSeconds = Number(config.get('ORDER_PAYMENT_MARGIN_SECONDS') ?? 120);
    this.demoDelivery = config.get('ORDER_DEMO_DELIVERY') === 'true';
    this.demoStageSeconds = Number(config.get('ORDER_DEMO_STAGE_SECONDS') ?? 60);
  }
}
