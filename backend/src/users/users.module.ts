import { Module } from '@nestjs/common';
import { SessionsModule } from '@/sessions/sessions.module';
import { PasswordService } from './password.service';
import { ProfileController } from './profile.controller';
import { ProfileService } from './profile.service';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';

@Module({
  imports: [SessionsModule],
  controllers: [UsersController, ProfileController],
  providers: [UsersService, ProfileService, PasswordService],
  exports: [UsersService, PasswordService],
})
export class UsersModule {}
