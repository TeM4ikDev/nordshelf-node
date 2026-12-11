import { CallHandler, ExecutionContext, Injectable, Logger, NestInterceptor } from '@nestjs/common';
import { Response } from 'express';
import { Observable, tap } from 'rxjs';
import { RequestWithId } from '../middleware/request-id.middleware';

@Injectable()
export class LoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger('HTTP');

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const http = context.switchToHttp();
    const request = http.getRequest<RequestWithId>();
    const response = http.getResponse<Response>();
    const startedAt = Date.now();

    return next.handle().pipe(
      tap({
        next: () =>
          this.logger.log(
            `${request.method} ${request.originalUrl} ${response.statusCode} ${Date.now() - startedAt}ms [${request.requestId}]`,
          ),
        error: (error: unknown) => {
          const status =
            typeof (error as { getStatus?: () => number }).getStatus === 'function'
              ? (error as { getStatus: () => number }).getStatus()
              : 500;
          this.logger.warn(`${request.method} ${request.originalUrl} ${status} ${Date.now() - startedAt}ms [${request.requestId}]`);
        },
      }),
    );
  }
}
