import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEmail, IsNotEmpty, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { emptyToNull, trimmed } from '@/common/utils/query.transformers';
import { NAME_MAX_LENGTH, PASSWORD_MIN_LENGTH, PHONE_PATTERN } from '@/common/constants/validation';

export class RegisterDto {
  @ApiProperty({ type: String })
  @Transform(trimmed)
  @IsString()
  @IsNotEmpty({ message: 'Name is required.' })
  @MaxLength(NAME_MAX_LENGTH)
  name: string;

  @ApiProperty({ type: String })
  @Transform(trimmed)
  @IsEmail({}, { message: 'Invalid email address.' })
  email: string;

  @ApiProperty({ type: String, nullable: true, required: false })
  @Transform(emptyToNull)
  @IsOptional()
  @Matches(PHONE_PATTERN, { message: 'Invalid phone number.' })
  phone?: string | null;

  @ApiProperty({ type: String })
  @IsString()
  @MinLength(PASSWORD_MIN_LENGTH, { message: `Password must be at least ${PASSWORD_MIN_LENGTH} characters.` })
  password: string;
}
