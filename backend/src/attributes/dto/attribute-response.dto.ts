import { AttributeType } from '@prisma/client';
import { ApiProperty } from '@nestjs/swagger';
import { AttributeWithOptions } from '../entities/attribute.entities';

export class AttributeOptionResponseDto {
  @ApiProperty({ type: Number })
  id: number;
  @ApiProperty({ type: String })
  value: string;
}

export class AttributeResponseDto {
  @ApiProperty({ type: Number })
  id: number;
  @ApiProperty({ type: String })
  code: string;
  @ApiProperty({ type: String })
  name: string;
  @ApiProperty({ enum: AttributeType })
  type: AttributeType;
  @ApiProperty({ type: () => AttributeOptionResponseDto, isArray: true })
  options: AttributeOptionResponseDto[];

  static from(attribute: AttributeWithOptions): AttributeResponseDto {
    return {
      id: attribute.id,
      code: attribute.code,
      name: attribute.name,
      type: attribute.type,
      options: attribute.options.map((option) => ({ id: option.id, value: option.value })),
    };
  }
}
