import { ApiProperty } from '@nestjs/swagger';
import { IsInt, Min } from 'class-validator';

export class SetStockDto {
  @ApiProperty({ type: Number })
  @IsInt()
  @Min(0)
  quantity: number;
}
