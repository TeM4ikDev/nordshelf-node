import { Body, Controller, Get, HttpCode, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiCreatedResponse, ApiOkResponse } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser } from '@/common/decorators/current-user.decorator';
import { JwtAuthGuard } from '@/common/guards/jwt-auth.guard';
import { UserThrottlerGuard } from '@/common/guards/user-throttler.guard';
import { AuthUser } from '@/common/interfaces/auth-user.interface';
import { UserResponseDto } from '@/users/dto/user-response.dto';
import { UsersService } from '@/users/users.service';
import { AuthResponseDto } from './dto/auth-response.dto';
import { LoginDto } from './dto/login.dto';
import { RefreshDto } from './dto/refresh.dto';
import { RegisterDto } from './dto/register.dto';
import { VerifyEmailDto } from './dto/verify-email.dto';
import { AuthService } from './auth.service';

const AUTH_LIMIT = 10;
const AUTH_WINDOW_MS = 60_000;

@Controller()
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly users: UsersService,
  ) {}

  @ApiCreatedResponse({ type: UserResponseDto })
  @Post('auth/register')
  @UseGuards(UserThrottlerGuard)
  @Throttle({ default: { limit: AUTH_LIMIT, ttl: AUTH_WINDOW_MS } })
  async register(@Body() dto: RegisterDto): Promise<UserResponseDto> {
    return UserResponseDto.from(
      await this.auth.register({ name: dto.name, email: dto.email, phone: dto.phone ?? null, password: dto.password }),
    );
  }

  @ApiOkResponse({ type: AuthResponseDto })
  @Post('auth/login')
  @HttpCode(200)
  @UseGuards(UserThrottlerGuard)
  @Throttle({ default: { limit: AUTH_LIMIT, ttl: AUTH_WINDOW_MS } })
  async login(@Body() dto: LoginDto): Promise<AuthResponseDto> {
    return AuthResponseDto.from(await this.auth.login(dto.email, dto.password));
  }

  @ApiOkResponse({ type: UserResponseDto })
  @Post('auth/verify-email')
  @HttpCode(200)
  async verifyEmail(@Body() dto: VerifyEmailDto): Promise<UserResponseDto> {
    return UserResponseDto.from(await this.auth.verifyEmail(dto.token));
  }

  @ApiOkResponse({ type: AuthResponseDto })
  @Post('auth/refresh')
  @HttpCode(200)
  async refresh(@Body() dto: RefreshDto): Promise<AuthResponseDto> {
    return AuthResponseDto.from(await this.auth.refresh(dto.refreshToken));
  }

  @Post('auth/logout')
  @HttpCode(204)
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  async logout(@CurrentUser() user: AuthUser): Promise<void> {
    await this.auth.logout(user.sessionId);
  }

  @ApiOkResponse({ type: UserResponseDto })
  @Get(['auth/profile', 'users/me'])
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  async me(@CurrentUser() user: AuthUser): Promise<UserResponseDto> {
    return UserResponseDto.from(await this.users.getById(user.id));
  }
}
