import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { Response } from 'express';
import { TooManyRequestsException } from '../exceptions/too-many-requests.exception';

const SERVER_ERROR_MESSAGE = 'Internal server error';
const RESERVED_KEYS = new Set(['statusCode', 'message', 'error']);

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();

    if (!(exception instanceof HttpException)) {
      this.logger.error(
        exception instanceof Error ? exception.message : String(exception),
        exception instanceof Error ? exception.stack : undefined,
      );
      response.status(HttpStatus.INTERNAL_SERVER_ERROR).json({ error: SERVER_ERROR_MESSAGE });
      return;
    }

    const status = exception.getStatus();
    if (exception instanceof TooManyRequestsException) {
      response.setHeader('Retry-After', String(exception.retryAfterSeconds));
    }

    if (status >= HttpStatus.INTERNAL_SERVER_ERROR) {
      this.logger.error(exception.message, exception.stack);
      response.status(status).json({ error: SERVER_ERROR_MESSAGE });
      return;
    }

    response.status(status).json({ ...this.extras(exception.getResponse()), error: this.messageOf(exception) });
  }

  private messageOf(exception: HttpException): string {
    const payload = exception.getResponse();
    if (typeof payload === 'string') {
      return payload;
    }
    const message = (payload as { message?: unknown }).message;
    if (Array.isArray(message)) {
      return message.join(', ');
    }
    return typeof message === 'string' ? message : exception.message;
  }

  private extras(payload: string | object): Record<string, unknown> {
    if (typeof payload === 'string') {
      return {};
    }
    return Object.fromEntries(Object.entries(payload).filter(([key]) => !RESERVED_KEYS.has(key)));
  }
}
