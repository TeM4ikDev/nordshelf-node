import { ApiProperty } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { Transform } from 'class-transformer';
import { IsBoolean, IsEmail, IsEnum, IsNotEmpty, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { emptyToNull } from '@/common/utils/query.transformers';
import { NAME_MAX_LENGTH, PHONE_PATTERN } from '@/common/constants/validation';

export class AdminUpdateUserDto {
  @ApiProperty({ type: String })
  @IsString()
  @IsNotEmpty()
  @MaxLength(NAME_MAX_LENGTH)
  name: string;

  @ApiProperty({ type: String, nullable: true, required: false })
  @Transform(emptyToNull)
  @IsOptional()
  @Matches(PHONE_PATTERN, { message: 'Invalid phone number.' })
  phone?: string | null;

  @ApiProperty({ type: String })
  @IsEmail()
  email: string;

  @ApiProperty({ enum: UserRole })
  @IsEnum(UserRole, { message: 'Invalid role.' })
  role: UserRole;

  @ApiProperty({ type: Boolean })
  @IsBoolean({ message: 'Field "banned" must be a boolean.' })
  banned: boolean;
}

export class SetUserRoleDto {
  @ApiProperty({ enum: UserRole })
  @IsEnum(UserRole, { message: 'Invalid role.' })
  role: UserRole;
}

export class SetUserBannedDto {
  @ApiProperty({ type: Boolean })
  @IsBoolean({ message: 'Field "banned" must be a boolean.' })
  banned: boolean;
}
