import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { AppConfig } from '@/config/app.config';
import { AuthUser } from '@/common/interfaces/auth-user.interface';
import { SessionsService } from '@/sessions/sessions.service';
import { UsersService } from '@/users/users.service';
import { AccessClaims } from './token.service';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    config: AppConfig,
    private readonly users: UsersService,
    private readonly sessions: SessionsService,
  ) {
    super({ jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(), ignoreExpiration: false, secretOrKey: config.jwtSecret });
  }

  async validate(claims: AccessClaims): Promise<AuthUser> {
    const session = await this.sessions.findActive(claims.sid, claims.sub);
    if (!session) {
      throw new UnauthorizedException('Unauthenticated');
    }
    const user = await this.users.findById(claims.sub);
    if (!user || user.banned) {
      throw new UnauthorizedException('Unauthenticated');
    }
    return { id: user.id, email: user.email, role: user.role, sessionId: session.id };
  }
}
