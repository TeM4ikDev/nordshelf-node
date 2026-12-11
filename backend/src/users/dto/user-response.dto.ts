import { UserRole } from '@prisma/client';
import { ApiProperty } from '@nestjs/swagger';
import { User } from '@prisma/client';

export class UserResponseDto {
  @ApiProperty({ type: String })
  id: string;
  @ApiProperty({ type: String })
  name: string;
  @ApiProperty({ type: String, nullable: true })
  phone: string | null;
  @ApiProperty({ type: String })
  email: string;
  @ApiProperty({ enum: UserRole })
  role: UserRole;
  @ApiProperty({ type: Boolean })
  banned: boolean;
  @ApiProperty({ type: String, nullable: true })
  emailVerifiedAt: string | null;
  @ApiProperty({ type: String, nullable: true })
  deletedAt: string | null;
  @ApiProperty({ type: String })
  createdAt: string;
  @ApiProperty({ type: String })
  updatedAt: string;

  static from(user: User): UserResponseDto {
    return {
      id: user.id,
      name: user.name,
      phone: user.phone,
      email: user.email,
      role: user.role,
      banned: user.banned,
      emailVerifiedAt: user.emailVerifiedAt?.toISOString() ?? null,
      deletedAt: user.deletedAt?.toISOString() ?? null,
      createdAt: user.createdAt.toISOString(),
      updatedAt: user.updatedAt.toISOString(),
    };
  }
}

export class UserListResponseDto {
  @ApiProperty({ type: () => UserResponseDto, isArray: true })
  data: UserResponseDto[];
  @ApiProperty({ type: Number })
  total: number;
}
