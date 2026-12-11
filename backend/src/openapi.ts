import { NestFactory } from '@nestjs/core';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { AppModule } from './app.module';
import { configureApp } from './app.setup';
import { buildOpenApiDocument } from './swagger';

const OUTPUT_FILE = 'openapi.json';
const JSON_INDENT = 2;

async function generate(): Promise<void> {
  const app = await NestFactory.create(AppModule, { preview: true, logger: false });
  configureApp(app);
  writeFileSync(join(process.cwd(), OUTPUT_FILE), `${JSON.stringify(buildOpenApiDocument(app), null, JSON_INDENT)}\n`);
  await app.close();
}

void generate();
