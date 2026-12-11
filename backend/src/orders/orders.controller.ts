import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UnprocessableEntityException,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiCreatedResponse, ApiHeader, ApiOkResponse } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser } from '@/common/decorators/current-user.decorator';
import { JwtAuthGuard } from '@/common/guards/jwt-auth.guard';
import { UserThrottlerGuard } from '@/common/guards/user-throttler.guard';
import { AuthUser } from '@/common/interfaces/auth-user.interface';
import { CheckoutService } from './checkout/checkout.service';
import { DeliveryService } from './delivery/delivery.service';
import { AdvanceDeliveryDto } from './dto/advance-delivery.dto';
import { CreateOrderDto } from './dto/create-order.dto';
import { ListOrdersQueryDto } from './dto/list-orders-query.dto';
import { OrderListResponseDto, OrderResponseDto } from './dto/order-response.dto';
import { OrderCancellationService } from './order-cancellation.service';
import { OrdersService } from './orders.service';

const IDEMPOTENCY_HEADER = 'Idempotency-Key';
const MAX_IDEMPOTENCY_KEY_LENGTH = 100;
const ORDER_LIMIT = 10;
const ORDER_WINDOW_MS = 60_000;

@Controller('orders')
@UseGuards(JwtAuthGuard, UserThrottlerGuard)
@ApiBearerAuth()
export class OrdersController {
  private requireIdempotencyKey(value: string | undefined): string {
    const key = value?.trim() ?? '';
    if (key === '' || key.length > MAX_IDEMPOTENCY_KEY_LENGTH) {
      throw new UnprocessableEntityException({
        message: 'The given data was invalid.',
        errors: {
          [IDEMPOTENCY_HEADER]: [
            `The ${IDEMPOTENCY_HEADER} header is required and must be at most ${MAX_IDEMPOTENCY_KEY_LENGTH} characters.`,
          ],
        },
      });
    }
    return key;
  }

  constructor(
    private readonly orders: OrdersService,
    private readonly checkout: CheckoutService,
    private readonly cancellation: OrderCancellationService,
    private readonly delivery: DeliveryService,
  ) {}

  @ApiCreatedResponse({ type: OrderResponseDto })
  @Post()
  @Throttle({ default: { limit: ORDER_LIMIT, ttl: ORDER_WINDOW_MS } })
  @ApiHeader({
    name: IDEMPOTENCY_HEADER,
    required: true,
    description: 'A unique key per checkout attempt; repeating it returns the same order.',
  })
  async create(
    @CurrentUser() actor: AuthUser,
    @Body() dto: CreateOrderDto,
    @Headers(IDEMPOTENCY_HEADER) idempotencyKey: string | undefined,
  ): Promise<OrderResponseDto> {
    const order = await this.checkout.create(actor, { idempotencyKey: this.requireIdempotencyKey(idempotencyKey), items: dto.items });
    return OrderResponseDto.from(order, true);
  }

  @ApiOkResponse({ type: OrderListResponseDto })
  @Get()
  async list(@CurrentUser() actor: AuthUser, @Query() query: ListOrdersQueryDto): Promise<OrderListResponseDto> {
    const list = await this.orders.list(actor, { status: query.status ?? null, page: query.page, perPage: query.perPage });
    return { data: list.items.map((order) => OrderResponseDto.from(order, order.userId === actor.id)), total: list.total };
  }

  @ApiOkResponse({ type: OrderResponseDto })
  @Get(':id')
  async show(@CurrentUser() actor: AuthUser, @Param('id', ParseUUIDPipe) id: string): Promise<OrderResponseDto> {
    const order = await this.orders.getVisible(actor, id);
    return OrderResponseDto.from(order, order.userId === actor.id);
  }

  @ApiOkResponse({ type: OrderResponseDto })
  @Post(':id/cancel')
  @HttpCode(200)
  async cancel(@CurrentUser() actor: AuthUser, @Param('id', ParseUUIDPipe) id: string): Promise<OrderResponseDto> {
    const order = await this.cancellation.cancel(actor, id);
    return OrderResponseDto.from(order, order.userId === actor.id);
  }

  @ApiOkResponse({ type: OrderResponseDto })
  @Post(':id/delivery')
  @HttpCode(200)
  async advance(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AdvanceDeliveryDto,
  ): Promise<OrderResponseDto> {
    const order = await this.delivery.advanceAsAdmin(actor, id, {
      expectedStage: dto.stage ?? null,
      note: dto.note ?? null,
      trackingNumber: dto.trackingNumber ?? null,
    });
    return OrderResponseDto.from(order, false);
  }
}
