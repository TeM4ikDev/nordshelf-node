import { ApiProperty } from '@nestjs/swagger';
import { AttributeType } from '@prisma/client';
import { ATTRIBUTE_CODE_PATTERN } from '@/common/constants/validation';
import { ArrayUnique, IsArray, IsEnum, IsNotEmpty, IsOptional, IsString, Matches, MaxLength } from 'class-validator';

export class CreateAttributeDto {
  @ApiProperty({ type: String })
  @IsString()
  @MaxLength(64)
  @Matches(ATTRIBUTE_CODE_PATTERN, { message: 'The code may contain only lowercase letters, digits and underscores.' })
  code: string;

  @ApiProperty({ type: String })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name: string;

  @ApiProperty({ enum: AttributeType })
  @IsEnum(AttributeType)
  type: AttributeType;

  @ApiProperty({ type: String, isArray: true, required: false })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  @MaxLength(255, { each: true })
  options?: string[];
}
