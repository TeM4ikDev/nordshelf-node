import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MinLength } from 'class-validator';
import { PASSWORD_MIN_LENGTH } from '@/common/constants/validation';

export class ChangePasswordDto {
  @ApiProperty({ type: String })
  @IsString()
  @IsNotEmpty({ message: 'Current password is required.' })
  currentPassword: string;

  @ApiProperty({ type: String })
  @IsString()
  @MinLength(PASSWORD_MIN_LENGTH, { message: `The new password must be at least ${PASSWORD_MIN_LENGTH} characters.` })
  newPassword: string;
}
