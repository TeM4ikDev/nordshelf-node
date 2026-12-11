import { ApiProperty } from '@nestjs/swagger';
import { User } from '@prisma/client';
import { UserResponseDto } from '@/users/dto/user-response.dto';

export interface AuthResult {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  user: User;
}

export class AuthResponseDto {
  @ApiProperty({ type: String })
  accessToken: string;
  @ApiProperty({ type: String })
  refreshToken: string;
  @ApiProperty({ type: Number })
  expiresIn: number;
  @ApiProperty({ type: () => UserResponseDto })
  user: UserResponseDto;

  static from(result: AuthResult): AuthResponseDto {
    return {
      accessToken: result.accessToken,
      refreshToken: result.refreshToken,
      expiresIn: result.expiresIn,
      user: UserResponseDto.from(result.user),
    };
  }
}
