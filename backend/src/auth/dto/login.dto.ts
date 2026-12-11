import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEmail, IsNotEmpty, IsString } from 'class-validator';
import { trimmed } from '@/common/utils/query.transformers';

export class LoginDto {
  @ApiProperty({ type: String })
  @Transform(trimmed)
  @IsEmail({}, { message: 'Please provide a valid email address and password.' })
  email: string;

  @ApiProperty({ type: String })
  @IsString()
  @IsNotEmpty({ message: 'Please provide a valid email address and password.' })
  password: string;
}
