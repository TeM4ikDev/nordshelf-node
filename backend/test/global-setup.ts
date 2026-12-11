import { execSync } from 'node:child_process';
import { config } from 'dotenv';

export default async function globalSetup(): Promise<void> {
  config({ path: ['.env'], quiet: true });
  const base = process.env.DATABASE_URL ?? '';
  const url = process.env.TEST_DATABASE_URL ?? base.replace(/\/([^/?]+)(\?.*)?$/, '/$1_test$2');
  if (!/_test(\?.*)?$/.test(url)) {
    throw new Error('The test database name must end with _test');
  }
  execSync('npx prisma migrate deploy', { env: { ...process.env, DATABASE_URL: url }, stdio: 'ignore' });
}
