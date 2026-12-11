import { config } from 'dotenv';
import { defineConfig, env } from 'prisma/config';

config({ path: [`.env.${process.env.NODE_ENV || 'development'}`, '.env'], quiet: true });

export default defineConfig({
  schema: 'prisma/schema.prisma',
  datasource: { url: env('DATABASE_URL') },
});
