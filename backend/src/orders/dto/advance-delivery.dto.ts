import { ApiProperty } from '@nestjs/swagger';
import { OrderStage } from '@prisma/client';
import { IsEnum, IsOptional, IsString, Matches, MaxLength } from 'class-validator';

const TRACKING_PATTERN = /^[A-Za-z0-9-]+$/;

export class AdvanceDeliveryDto {
  @ApiProperty({ enum: OrderStage, nullable: true, required: false })
  @IsOptional()
  @IsEnum(OrderStage)
  stage?: OrderStage | null;

  @ApiProperty({ type: String, nullable: true, required: false })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  note?: string | null;

  @ApiProperty({ type: String, nullable: true, required: false })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  @Matches(TRACKING_PATTERN, { message: 'The tracking number may contain only letters, digits and dashes.' })
  trackingNumber?: string | null;
}
