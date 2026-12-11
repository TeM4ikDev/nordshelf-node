import { ApiOkResponse } from '@nestjs/swagger';
import { Body, Controller, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { Auth } from '@/common/decorators/auth.decorator';
import { CurrentUser } from '@/common/decorators/current-user.decorator';
import { AuthUser } from '@/common/interfaces/auth-user.interface';
import { AdminUpdateUserDto, SetUserBannedDto, SetUserRoleDto } from './dto/admin-update-user.dto';
import { ListUsersQueryDto } from './dto/list-users-query.dto';
import { UserListResponseDto, UserResponseDto } from './dto/user-response.dto';
import { UsersService } from './users.service';

@Controller('admin/users')
@Auth(UserRole.ADMIN)
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @ApiOkResponse({ type: UserListResponseDto })
  @Get()
  async list(@Query() query: ListUsersQueryDto): Promise<UserListResponseDto> {
    const list = await this.users.list({ page: query.page, perPage: query.perPage, search: query.search?.trim() || null });
    return { data: list.items.map((user) => UserResponseDto.from(user)), total: list.total };
  }

  @ApiOkResponse({ type: UserResponseDto })
  @Get(':id')
  async show(@Param('id') id: string): Promise<UserResponseDto> {
    return UserResponseDto.from(await this.users.findIncludingDeleted(id));
  }

  @ApiOkResponse({ type: UserResponseDto })
  @Patch(':id')
  async update(@CurrentUser() actor: AuthUser, @Param('id') id: string, @Body() dto: AdminUpdateUserDto): Promise<UserResponseDto> {
    const updated = await this.users.update(actor.id, id, { name: dto.name, phone: dto.phone ?? null, role: dto.role, banned: dto.banned });
    return UserResponseDto.from(updated);
  }

  @ApiOkResponse({ type: UserResponseDto })
  @Post(':id/ban')
  @HttpCode(200)
  async ban(@CurrentUser() actor: AuthUser, @Param('id') id: string, @Body() dto: SetUserBannedDto): Promise<UserResponseDto> {
    return UserResponseDto.from(await this.users.setBanned(actor.id, id, dto.banned));
  }

  @ApiOkResponse({ type: UserResponseDto })
  @Post(':id/role')
  @HttpCode(200)
  async role(@CurrentUser() actor: AuthUser, @Param('id') id: string, @Body() dto: SetUserRoleDto): Promise<UserResponseDto> {
    return UserResponseDto.from(await this.users.setRole(actor.id, id, dto.role));
  }
}
