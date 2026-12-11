import { BadGatewayException } from '@nestjs/common';

export class PaymentsUnavailableException extends BadGatewayException {
  constructor() {
    super('The payment provider is not available.');
  }
}
