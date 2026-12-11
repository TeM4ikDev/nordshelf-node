import { Controller, Headers, HttpCode, Post, RawBodyRequest, Req, UnauthorizedException } from '@nestjs/common';
import { Request } from 'express';
import { OrderPaymentsService } from './order-payments.service';

@Controller('webhooks')
export class StripeWebhookController {
  constructor(private readonly payments: OrderPaymentsService) {}

  @Post('stripe')
  @HttpCode(200)
  async stripe(
    @Req() request: RawBodyRequest<Request>,
    @Headers('stripe-signature') signature: string | undefined,
  ): Promise<{ received: boolean }> {
    if (!request.rawBody || !signature) {
      throw new UnauthorizedException('Invalid webhook signature.');
    }
    await this.payments.handleWebhook(request.rawBody, signature);
    return { received: true };
  }
}
