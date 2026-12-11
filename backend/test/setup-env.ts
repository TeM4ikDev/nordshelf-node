import { config } from 'dotenv';

config({ path: ['.env'], quiet: true });

const base = process.env.DATABASE_URL ?? '';
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? base.replace(/\/([^/?]+)(\?.*)?$/, '/$1_test$2');
process.env.NODE_ENV = 'test';
process.env.SMTP_HOST ??= 'localhost';
process.env.SMTP_PORT ??= '1025';
process.env.DISABLE_RATE_LIMIT = 'true';
