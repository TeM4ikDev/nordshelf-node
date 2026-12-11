import { INestApplication } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { LoggingInterceptor } from './common/interceptors/logging.interceptor';
import { requestId } from './common/middleware/request-id.middleware';
import { createValidationPipe } from './common/pipes/validation.pipe';

export const configureApp = (app: INestApplication): void => {
  (app as NestExpressApplication).set('query parser', 'extended');
  app.use(requestId);
  app.setGlobalPrefix('api');
  app.useGlobalPipes(createValidationPipe());
  app.useGlobalFilters(new HttpExceptionFilter());
  app.useGlobalInterceptors(new LoggingInterceptor());
};
