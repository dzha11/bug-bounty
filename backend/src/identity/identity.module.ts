import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { SecurityEvents } from './audit/security-events.js';
import { AuthController } from './auth/auth.controller.js';
import { AuthService } from './auth/auth.service.js';
import { TokenService } from './auth/token.service.js';
import { TotpService } from './auth/totp.service.js';
import { UserTokensService } from './auth/user-tokens.service.js';
import { AccessGuard } from './authorization/access.guard.js';
import { ConsoleMailer, MAILER } from './mail/mailer.js';
import {
  breachedPasswordCheckerProvider,
  LocalBreachedPasswordChecker,
} from './passwords/breached-passwords.js';
import { PasswordHasher } from './passwords/password-hasher.js';
import { PasswordPolicyService } from './passwords/password-policy.service.js';
import { UsersController } from './users/users.controller.js';
import { UsersRepository } from './users/users.repository.js';
import { UsersService } from './users/users.service.js';

/** Identity and access: users, roles, permissions, authentication, 2FA. */
@Module({
  imports: [JwtModule.register({})],
  controllers: [AuthController, UsersController],
  providers: [
    AuthService,
    TokenService,
    TotpService,
    UserTokensService,
    UsersRepository,
    UsersService,
    PasswordHasher,
    PasswordPolicyService,
    LocalBreachedPasswordChecker,
    breachedPasswordCheckerProvider,
    SecurityEvents,
    { provide: MAILER, useClass: ConsoleMailer },
    // Runs after the global rate limiter (registered in AppModule) on every request.
    { provide: APP_GUARD, useClass: AccessGuard },
  ],
  exports: [TokenService, UsersRepository, SecurityEvents],
})
export class IdentityModule {}
