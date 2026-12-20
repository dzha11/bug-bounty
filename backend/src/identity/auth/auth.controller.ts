import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiZodBody } from '../../common/openapi/zod-openapi.js';
import type { CookieOptions, Request, Response } from 'express';
import { ZodValidationPipe } from '../../common/validation/zod-validation.pipe.js';
import { env, ENV, type Env } from '../../config/env.js';
import {
  CurrentUser,
  Public,
  RequirePermissions,
  type AuthUser,
} from '../authorization/decorators.js';
import {
  acceptInviteSchema,
  activateTotpSchema,
  emailOnlySchema,
  loginSchema,
  mfaTokenSchema,
  registerSchema,
  tokenSchema,
  verifySecondFactorSchema,
  type AcceptInviteDto,
  type ActivateTotpDto,
  type LoginDto,
  type RegisterDto,
  type VerifySecondFactorDto,
} from './auth.schemas.js';
import { AuthService, type Session } from './auth.service.js';
import type { ClientInfo } from './token.service.js';

/**
 * The refresh token lives only in an HttpOnly cookie: JavaScript (and so an XSS payload)
 * can't read it. SameSite=Strict stops other sites from sending it (CSRF), and the path
 * limits it to the auth endpoints. The access token is returned in the body and kept in
 * memory by the web app.
 */
export const REFRESH_COOKIE = 'ch_refresh';

/** NFR-05: stricter rate limit on every auth endpoint (per IP, per minute). */
@Throttle({
  default: { limit: () => env().AUTH_RATE_LIMIT_PER_MINUTE, ttl: 60_000 },
})
@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    @Inject(ENV) private readonly config: Env,
  ) {}

  @ApiOperation({ summary: 'Register a researcher (FR-01)' })
  @ApiZodBody(registerSchema)
  @Public()
  @Post('register')
  @HttpCode(HttpStatus.CREATED)
  async register(
    @Body(new ZodValidationPipe(registerSchema)) dto: RegisterDto,
    @Req() req: Request,
  ) {
    await this.auth.register(dto, clientInfo(req));
    return {
      message: 'Account created. Check your e-mail to confirm the address.',
    };
  }

  @ApiOperation({
    summary: 'Confirm the e-mail address with the token from the link',
  })
  @ApiZodBody(tokenSchema)
  @Public()
  @Post('verify-email')
  @HttpCode(HttpStatus.OK)
  async verifyEmail(
    @Body(new ZodValidationPipe(tokenSchema)) dto: { token: string },
  ) {
    await this.auth.verifyEmail(dto.token);
    return { message: 'E-mail confirmed. You can sign in now.' };
  }

  @ApiOperation({ summary: 'Send a new confirmation link' })
  @ApiZodBody(emailOnlySchema)
  @Public()
  @Post('resend-verification')
  @HttpCode(HttpStatus.ACCEPTED)
  async resendVerification(
    @Body(new ZodValidationPipe(emailOnlySchema)) dto: { email: string },
  ) {
    await this.auth.resendVerification(dto.email);
    return {
      message:
        'If the account exists and is not confirmed yet, we sent a new link.',
    };
  }

  @ApiOperation({ summary: 'Invited staff member sets a password' })
  @ApiZodBody(acceptInviteSchema)
  @Public()
  @Post('accept-invite')
  @HttpCode(HttpStatus.OK)
  async acceptInvite(
    @Body(new ZodValidationPipe(acceptInviteSchema)) dto: AcceptInviteDto,
  ) {
    await this.auth.acceptInvite(dto);
    return { message: 'Password set. You can sign in now.' };
  }

  @ApiOperation({
    summary: 'Login step 1: e-mail and password, returns an mfaToken',
  })
  @ApiZodBody(loginSchema)
  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  login(
    @Body(new ZodValidationPipe(loginSchema)) dto: LoginDto,
    @Req() req: Request,
  ) {
    return this.auth.login(dto, clientInfo(req));
  }

  @ApiOperation({
    summary:
      'First login: get the QR code and secret for the authenticator app',
  })
  @ApiZodBody(mfaTokenSchema)
  @Public()
  @Post('2fa/setup')
  @HttpCode(HttpStatus.OK)
  setupTotp(
    @Body(new ZodValidationPipe(mfaTokenSchema)) dto: { mfaToken: string },
  ) {
    return this.auth.setupTotp(dto.mfaToken);
  }

  @ApiOperation({
    summary:
      'First login: confirm 2FA with a code, returns a session and recovery codes',
  })
  @ApiZodBody(activateTotpSchema)
  @Public()
  @Post('2fa/activate')
  @HttpCode(HttpStatus.OK)
  async activateTotp(
    @Body(new ZodValidationPipe(activateTotpSchema)) dto: ActivateTotpDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { session, recoveryCodes } = await this.auth.activateTotp(
      dto,
      clientInfo(req),
    );
    return { ...this.sendSession(res, session), recoveryCodes };
  }

  @ApiOperation({
    summary: 'Login step 2: TOTP code or recovery code, returns a session',
  })
  @ApiZodBody(verifySecondFactorSchema)
  @Public()
  @Post('login/2fa')
  @HttpCode(HttpStatus.OK)
  async verifySecondFactor(
    @Body(new ZodValidationPipe(verifySecondFactorSchema))
    dto: VerifySecondFactorDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.sendSession(
      res,
      await this.auth.verifySecondFactor(dto, clientInfo(req)),
    );
  }

  @ApiOperation({
    summary: 'New access token from the refresh cookie (rotates the cookie)',
  })
  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    try {
      return this.sendSession(
        res,
        await this.auth.refresh(readRefreshCookie(req), clientInfo(req)),
      );
    } catch (err) {
      res.clearCookie(REFRESH_COOKIE, this.cookieOptions());
      throw err;
    }
  }

  @ApiOperation({ summary: 'Sign out: revokes the refresh token' })
  @Public()
  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  async logout(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    await this.auth.logout(readRefreshCookie(req), clientInfo(req));
    res.clearCookie(REFRESH_COOKIE, this.cookieOptions());
  }

  @ApiOperation({ summary: 'Current user, roles and permissions' })
  @RequirePermissions('profile:read:own')
  @Get('me')
  me(@CurrentUser() user: AuthUser) {
    return this.auth.me(user);
  }

  private sendSession(res: Response, session: Session) {
    res.cookie(REFRESH_COOKIE, session.refreshToken, {
      ...this.cookieOptions(),
      expires: session.refreshTokenExpiresAt,
    });
    return {
      accessToken: session.accessToken,
      tokenType: session.tokenType,
      expiresIn: session.expiresIn,
    };
  }

  private cookieOptions(): CookieOptions {
    return {
      httpOnly: true,
      secure: this.config.COOKIE_SECURE,
      sameSite: 'strict',
      path: '/api/auth',
    };
  }
}

function readRefreshCookie(req: Request): string | undefined {
  const value = (req.cookies as Record<string, unknown> | undefined)?.[
    REFRESH_COOKIE
  ];
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

function clientInfo(req: Request): ClientInfo {
  return { ip: req.ip ?? null, userAgent: req.get('user-agent') ?? null };
}
