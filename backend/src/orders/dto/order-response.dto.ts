import { RefundStatus } from '@prisma/client';
import { OrderStage } from '@prisma/client';
import { OrderStatus } from '@prisma/client';
import { ApiProperty } from '@nestjs/swagger';
import { OrderEntity } from '../entities/order.entity';
import { isDeliverable, nextDeliveryStage } from '../order-status.rules';

export class OrderItemResponseDto {
  @ApiProperty({ type: Number })
  productId: number;
  @ApiProperty({ type: String })
  name: string;
  @ApiProperty({ type: Number })
  priceMinor: number;
  @ApiProperty({ type: Number })
  quantity: number;
}

export class OrderHistoryResponseDto {
  @ApiProperty({ enum: OrderStage })
  stage: OrderStage;
  @ApiProperty({ type: String, nullable: true })
  note: string | null;
  @ApiProperty({ type: String })
  occurredAt: string;
}

export class OrderResponseDto {
  @ApiProperty({ type: String })
  id: string;
  @ApiProperty({ type: String })
  userId: string;
  @ApiProperty({ type: String })
  userEmail: string;
  @ApiProperty({ enum: OrderStatus })
  status: OrderStatus;
  @ApiProperty({ type: Number })
  totalMinor: number;
  @ApiProperty({ type: String })
  currency: string;
  @ApiProperty({ type: () => OrderItemResponseDto, isArray: true })
  items: OrderItemResponseDto[];
  @ApiProperty({ type: String, nullable: true })
  clientSecret: string | null;
  @ApiProperty({ type: String, nullable: true })
  paymentExpiresAt: string | null;
  @ApiProperty({ type: String, nullable: true })
  failureReason: string | null;
  @ApiProperty({ type: String })
  createdAt: string;
  @ApiProperty({ enum: OrderStage })
  stage: OrderStage;
  @ApiProperty({ enum: OrderStage, nullable: true })
  nextStage: OrderStage | null;
  @ApiProperty({ type: String, nullable: true })
  trackingNumber: string | null;
  @ApiProperty({ enum: RefundStatus, nullable: true })
  refundStatus: RefundStatus | null;
  @ApiProperty({ type: () => OrderHistoryResponseDto, isArray: true })
  history: OrderHistoryResponseDto[];

  static from(order: OrderEntity, revealSecret: boolean): OrderResponseDto {
    return {
      id: order.id,
      userId: order.userId,
      userEmail: order.userEmail,
      status: order.status,
      totalMinor: order.totalMinor,
      currency: order.currency,
      items: order.items.map((item) => ({
        productId: item.productId,
        name: item.name,
        priceMinor: item.priceMinor,
        quantity: item.quantity,
      })),
      clientSecret: revealSecret ? order.clientSecret : null,
      paymentExpiresAt: order.paymentExpiresAt?.toISOString() ?? null,
      failureReason: order.failureReason,
      createdAt: order.createdAt.toISOString(),
      stage: order.stage,
      nextStage: isDeliverable(order.status) ? nextDeliveryStage(order.stage) : null,
      trackingNumber: order.trackingNumber,
      refundStatus: order.refundStatus,
      history: order.history.map((entry) => ({ stage: entry.stage, note: entry.note, occurredAt: entry.createdAt.toISOString() })),
    };
  }
}

export class OrderListResponseDto {
  @ApiProperty({ type: () => OrderResponseDto, isArray: true })
  data: OrderResponseDto[];
  @ApiProperty({ type: Number })
  total: number;
}
