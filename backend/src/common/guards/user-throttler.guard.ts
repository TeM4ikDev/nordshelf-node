import { ExecutionContext, Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import { ThrottlerLimitDetail } from '@nestjs/throttler/dist/throttler.guard.interface';
import { Request } from 'express';
import { TooManyRequestsException } from '../exceptions/too-many-requests.exception';
import { AuthUser } from '../interfaces/auth-user.interface';

@Injectable()
export class UserThrottlerGuard extends ThrottlerGuard {
  protected async getTracker(request: Request & { user?: AuthUser }): Promise<string> {
    return request.user?.id ? `user:${request.user.id}` : String(request.ip ?? 'unknown');
  }

  protected async throwThrottlingException(_context: ExecutionContext, detail: ThrottlerLimitDetail): Promise<void> {
    throw new TooManyRequestsException(Math.max(1, detail.timeToBlockExpire || detail.timeToExpire));
  }
}
