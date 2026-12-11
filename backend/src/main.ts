import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import * as express from 'express';
import helmet from 'helmet';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { AppModule } from './app.module';
import { configureApp } from './app.setup';
import { AppConfig } from './config/app.config';
import { setupSwagger } from './swagger';

const DEFAULT_PORT = 8080;
const BODY_LIMIT = '1mb';
const API_PREFIX = '/api';
const ADMIN_PREFIX = '/admin-panel';

const CONTENT_SECURITY_POLICY = {
  defaultSrc: ["'self'"],
  scriptSrc: ["'self'", 'https://js.stripe.com'],
  styleSrc: ["'self'", "'unsafe-inline'"],
  imgSrc: ["'self'", 'data:', 'https:'],
  fontSrc: ["'self'", 'data:'],
  connectSrc: ["'self'", 'https://api.stripe.com'],
  frameSrc: ['https://js.stripe.com', 'https://hooks.stripe.com'],
  objectSrc: ["'none'"],
  baseUri: ["'self'"],
  frameAncestors: ["'self'"],
};

const serveFrontends = (app: NestExpressApplication): void => {
  const adminDist = join(__dirname, '../../admin-panel/dist');
  const clientDist = join(__dirname, '../../client/dist');

  if (existsSync(adminDist)) {
    app.use(ADMIN_PREFIX, express.static(adminDist));
  }
  if (existsSync(clientDist)) {
    app.use(express.static(clientDist));
  }

  app.use((request: express.Request, response: express.Response, next: express.NextFunction) => {
    if (request.method !== 'GET' || request.path.startsWith(API_PREFIX)) {
      next();
      return;
    }
    const entry = request.path.startsWith(ADMIN_PREFIX) ? join(adminDist, 'index.html') : join(clientDist, 'index.html');
    if (existsSync(entry)) {
      response.sendFile(entry);
      return;
    }
    next();
  });
};

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { rawBody: true, bodyParser: false });
  const config = app.get(AppConfig);
  const production = process.env.NODE_ENV === 'production';

  const proxyHops = Number(process.env.TRUST_PROXY);
  if (proxyHops > 0) {
    app.set('trust proxy', proxyHops);
  }

  app.use(helmet({ contentSecurityPolicy: production ? { directives: CONTENT_SECURITY_POLICY } : false }));
  if (config.corsOrigins.length > 0) {
    app.enableCors({ origin: config.corsOrigins });
  }
  configureApp(app);

  app.useBodyParser('json', { limit: BODY_LIMIT });
  app.useBodyParser('urlencoded', { limit: BODY_LIMIT, extended: true });
  app.use(`${API_PREFIX}/uploads`, express.static(join(process.cwd(), 'uploads')));

  if (!production) {
    setupSwagger(app);
  }
  serveFrontends(app);

  await app.listen(Number(process.env.PORT) || DEFAULT_PORT);
}

void bootstrap();
