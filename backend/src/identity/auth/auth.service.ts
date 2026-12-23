import {
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { and, eq, isNull } from 'drizzle-orm';
import { ENV, type Env } from '../../config/env.js';
import { DB, type Database } from '../../database/database.module.js';
import { recoveryCodes } from '../../database/schema/index.js';
import { SecurityEvents } from '../audit/security-events.js';
import type { AuthUser } from '../authorization/decorators.js';
import { maskIin } from '../domain/iin.js';
import { permissionsFor } from '../domain/permissions.js';
import { MAILER, type Mailer } from '../mail/mailer.js';
import { verificationEmail } from '../mail/templates.js';
import { PasswordHasher } from '../passwords/password-hasher.js';
import { PasswordPolicyService } from '../passwords/password-policy.service.js';
import {
  UsersRepository,
  type UserWithRoles,
} from '../users/users.repository.js';
import type {
  AcceptInviteDto,
  ActivateTotpDto,
  LoginDto,
  RegisterDto,
  VerifySecondFactorDto,
} from './auth.schemas.js';
import { TokenService, type ClientInfo } from './token.service.js';
import { hashRecoveryCode, TotpService } from './totp.service.js';
import { UserTokensService } from './user-tokens.service.js';

/** FR-02 AC3: 5 failed attempts lock the account for 15 minutes. */
export const MAX_FAILED_LOGINS = 5;
export const LOCK_MINUTES = 15;

const INVALID_CREDENTIALS = 'Invalid e-mail or password';
const INVALID_CODE = 'Invalid or expired code';

export interface Session {
  accessToken: string;
  tokenType: 'Bearer';
  expiresIn: number;
  refreshToken: string;
  refreshTokenExpiresAt: Date;
}

/**
 * Authentication use cases.
 *
 * Login is two steps, because 2FA is mandatory (FR-02):
 *   1. POST /auth/login with e-mail + password -> short-lived mfaToken
 *   2a. first login: POST /auth/2fa/setup, then /auth/2fa/activate with a code -> session + recovery codes
 *   2b. later logins: POST /auth/login/2fa with a TOTP code or a recovery code -> session
 * Failed passwords and failed codes both count towards the lockout.
 */
@Injectable()
export class AuthService {
  constructor(
    private readonly users: UsersRepository,
    private readonly hasher: PasswordHasher,
    private readonly passwordPolicy: PasswordPolicyService,
    private readonly tokens: TokenService,
    private readonly userTokens: UserTokensService,
    private readonly totp: TotpService,
    private readonly events: SecurityEvents,
    @Inject(MAILER) private readonly mailer: Mailer,
    @Inject(ENV) private readonly config: Env,
    @Inject(DB) private readonly db: Database,
  ) {}

  // ---------- registration (FR-01) ----------

  async register(dto: RegisterDto, client: ClientInfo): Promise<void> {
    await this.passwordPolicy.assertAcceptable(dto.password, dto.email);
    if (await this.users.existsByEmailOrIin(dto.email, dto.iin)) {
      throw new ConflictException(
        'An account with this e-mail or IIN already exists',
      );
    }
    let user: UserWithRoles;
    try {
      user = await this.users.create(
        {
          email: dto.email,
          fullName: dto.fullName,
          iin: dto.iin,
          phone: dto.phone,
          passwordHash: await this.hasher.hash(dto.password),
          status: 'pending_verification',
        },
        ['researcher'],
      );
    } catch (err) {
      // Two parallel registrations: the unique index catches the second one.
      if (
        (err as { cause?: { code?: string } }).cause?.code === '23505' ||
        (err as { code?: string }).code === '23505'
      ) {
        throw new ConflictException(
          'An account with this e-mail or IIN already exists',
        );
      }
      throw err;
    }
    await this.events.record({
      type: 'user.registered',
      subjectId: user.id,
      ip: client.ip,
    });
    await this.sendVerificationEmail(user);
  }

  async verifyEmail(token: string): Promise<void> {
    const userId = await this.userTokens.consume(token, 'email_verification');
    const user = userId ? await this.users.findById(userId) : null;
    if (!user)
      throw new HttpException(
        'This link is invalid or has expired',
        HttpStatus.BAD_REQUEST,
      );
    if (user.status === 'pending_verification') {
      await this.users.update(user.id, {
        status: 'active',
        emailVerifiedAt: new Date(),
      });
      await this.events.record({
        type: 'user.email_verified',
        subjectId: user.id,
      });
    }
  }

  /** Always succeeds from the caller's view, so it can't be used to find registered e-mails. */
  async resendVerification(email: string): Promise<void> {
    const user = await this.users.findByEmail(email);
    if (user?.status === 'pending_verification' && user.passwordHash)
      await this.sendVerificationEmail(user);
  }

  /** A staff member invited by an administrator sets their own password. */
  async acceptInvite(dto: AcceptInviteDto): Promise<void> {
    const userId = await this.userTokens.consume(dto.token, 'invite');
    const user = userId ? await this.users.findById(userId) : null;
    if (!user || user.status !== 'pending_verification') {
      throw new HttpException(
        'This link is invalid or has expired',
        HttpStatus.BAD_REQUEST,
      );
    }
    await this.passwordPolicy.assertAcceptable(dto.password, user.email);
    await this.users.update(user.id, {
      passwordHash: await this.hasher.hash(dto.password),
      status: 'active',
      emailVerifiedAt: new Date(),
    });
    await this.events.record({
      type: 'user.invite_accepted',
      subjectId: user.id,
    });
  }

  // ---------- login, step 1: password ----------

  async login(
    dto: LoginDto,
    client: ClientInfo,
  ): Promise<{ mfaToken: string; next: 'totp' | 'setup_totp' }> {
    const user = await this.users.findByEmail(dto.email);
    if (user) this.assertNotLocked(user);

    const passwordOk = await this.hasher.verify(
      user?.passwordHash ?? null,
      dto.password,
    );
    if (!user || !passwordOk) {
      if (user) await this.failAttempt(user, client, 'password');
      else
        await this.events.record({
          type: 'auth.login_failed',
          ip: client.ip,
          details: { reason: 'unknown_email' },
        });
      throw new UnauthorizedException(INVALID_CREDENTIALS);
    }

    // Only reveal the account state after the password was proven.
    this.assertCanSignIn(user);
    if (this.hasher.needsRehash(user.passwordHash!)) {
      await this.users.update(user.id, {
        passwordHash: await this.hasher.hash(dto.password),
      });
    }
    await this.events.record({
      type: 'auth.login_password_ok',
      subjectId: user.id,
      ip: client.ip,
    });
    return {
      mfaToken: await this.tokens.signMfaToken(user.id),
      next: user.totpEnabledAt ? 'totp' : 'setup_totp',
    };
  }

  // ---------- login, step 2: TOTP setup on first login (FR-02 AC1, AC4) ----------

  async setupTotp(mfaToken: string) {
    const user = await this.userFromMfaToken(mfaToken);
    if (user.totpEnabledAt)
      throw new ConflictException(
        'Two-factor authentication is already enabled',
      );
    const setup = await this.totp.createSetup(user.id, user.email);
    await this.users.update(user.id, {
      totpSecretEnc: setup.encryptedSecret,
      totpLastTimeStep: null,
    });
    return {
      otpauthUri: setup.otpauthUri,
      qrCodeDataUrl: setup.qrCodeDataUrl,
      secret: setup.secret,
    };
  }

  async activateTotp(
    dto: ActivateTotpDto,
    client: ClientInfo,
  ): Promise<{ session: Session; recoveryCodes: string[] }> {
    const user = await this.userFromMfaToken(dto.mfaToken);
    if (user.totpEnabledAt)
      throw new ConflictException(
        'Two-factor authentication is already enabled',
      );
    if (!user.totpSecretEnc)
      throw new ConflictException('Start the two-factor setup first');

    await this.checkTotp(user, dto.code, client);

    const { codes, hashes } = this.totp.generateRecoveryCodes();
    await this.db.transaction(async (tx) => {
      await tx.delete(recoveryCodes).where(eq(recoveryCodes.userId, user.id));
      await tx
        .insert(recoveryCodes)
        .values(hashes.map((codeHash) => ({ userId: user.id, codeHash })));
    });
    await this.users.update(user.id, { totpEnabledAt: new Date() });
    await this.events.record({
      type: 'auth.totp_enabled',
      subjectId: user.id,
      ip: client.ip,
    });
    return {
      session: await this.startSession(user, client),
      recoveryCodes: codes,
    };
  }

  // ---------- login, step 2: TOTP or recovery code (FR-02 AC2) ----------

  async verifySecondFactor(
    dto: VerifySecondFactorDto,
    client: ClientInfo,
  ): Promise<Session> {
    const user = await this.userFromMfaToken(dto.mfaToken);
    if (!user.totpEnabledAt || !user.totpSecretEnc)
      throw new ConflictException('Set up two-factor authentication first');

    if (dto.code) {
      await this.checkTotp(user, dto.code, client);
    } else {
      const [used] = await this.db
        .update(recoveryCodes)
        .set({ usedAt: new Date() })
        .where(
          and(
            eq(recoveryCodes.userId, user.id),
            eq(recoveryCodes.codeHash, hashRecoveryCode(dto.recoveryCode!)),
            isNull(recoveryCodes.usedAt),
          ),
        )
        .returning({ id: recoveryCodes.id });
      if (!used) {
        await this.failAttempt(user, client, 'recovery_code');
        throw new UnauthorizedException(INVALID_CODE);
      }
      await this.events.record({
        type: 'auth.recovery_code_used',
        subjectId: user.id,
        ip: client.ip,
      });
    }
    return this.startSession(user, client);
  }

  // ---------- session ----------

  async refresh(
    refreshToken: string | undefined,
    client: ClientInfo,
  ): Promise<Session> {
    if (!refreshToken) throw new UnauthorizedException('Not authenticated');
    const result = await this.tokens.rotateRefreshToken(refreshToken, client);
    if (!result.ok) {
      if (result.reason === 'reused') {
        await this.events.record({
          type: 'auth.refresh_reuse_detected',
          subjectId: result.userId,
          ip: client.ip,
        });
      }
      throw new UnauthorizedException('Session expired, please sign in again');
    }
    const user = await this.users.findById(result.userId);
    if (!user || user.status !== 'active') {
      await this.tokens.revokeAllForUser(result.userId);
      throw new UnauthorizedException('Session expired, please sign in again');
    }
    return {
      accessToken: await this.tokens.signAccessToken(user.id),
      tokenType: 'Bearer',
      expiresIn: this.config.ACCESS_TOKEN_TTL_SECONDS,
      refreshToken: result.token,
      refreshTokenExpiresAt: result.expiresAt,
    };
  }

  async logout(
    refreshToken: string | undefined,
    client: ClientInfo,
  ): Promise<void> {
    if (!refreshToken) return;
    const userId = await this.tokens.revokeFamilyOf(refreshToken);
    if (userId)
      await this.events.record({
        type: 'auth.logout',
        subjectId: userId,
        ip: client.ip,
      });
  }

  async me(authUser: AuthUser) {
    const user = await this.users.findById(authUser.id);
    if (!user) throw new UnauthorizedException('Not authenticated');
    return {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      phone: user.phone,
      iin: maskIin(user.iin),
      roles: user.roles,
      permissions: [...permissionsFor(user.roles)].sort(),
      twoFactorEnabled: !!user.totpEnabledAt,
      createdAt: user.createdAt,
    };
  }

  // ---------- helpers ----------

  private async userFromMfaToken(mfaToken: string): Promise<UserWithRoles> {
    const userId = await this.tokens.verify(mfaToken, 'mfa');
    const user = userId ? await this.users.findById(userId) : null;
    if (!user)
      throw new UnauthorizedException(
        'Your sign-in has expired, enter your password again',
      );
    this.assertNotLocked(user);
    this.assertCanSignIn(user);
    return user;
  }

  private async checkTotp(
    user: UserWithRoles,
    code: string,
    client: ClientInfo,
  ): Promise<void> {
    const timeStep = await this.totp.verify(
      user.id,
      user.totpSecretEnc!,
      code,
      user.totpLastTimeStep,
    );
    // The conditional update makes a code single-use even under parallel requests.
    if (
      timeStep === null ||
      !(await this.users.claimTotpTimeStep(user.id, timeStep))
    ) {
      await this.failAttempt(user, client, 'totp');
      throw new UnauthorizedException(INVALID_CODE);
    }
  }

  private async startSession(
    user: UserWithRoles,
    client: ClientInfo,
  ): Promise<Session> {
    await this.users.resetFailedLogins(user.id);
    const refresh = await this.tokens.issueRefreshToken(user.id, client);
    await this.events.record({
      type: 'auth.login_succeeded',
      subjectId: user.id,
      ip: client.ip,
    });
    return {
      accessToken: await this.tokens.signAccessToken(user.id),
      tokenType: 'Bearer',
      expiresIn: this.config.ACCESS_TOKEN_TTL_SECONDS,
      refreshToken: refresh.token,
      refreshTokenExpiresAt: refresh.expiresAt,
    };
  }

  private async failAttempt(
    user: UserWithRoles,
    client: ClientInfo,
    factor: string,
  ): Promise<void> {
    const { locked } = await this.users.registerFailedLogin(
      user.id,
      MAX_FAILED_LOGINS,
      LOCK_MINUTES,
    );
    await this.events.record({
      type: 'auth.login_failed',
      subjectId: user.id,
      ip: client.ip,
      details: { factor },
    });
    if (locked) {
      await this.events.record({
        type: 'auth.account_locked',
        subjectId: user.id,
        ip: client.ip,
      });
      throw this.lockedError();
    }
  }

  private assertNotLocked(user: UserWithRoles): void {
    if (user.lockedUntil && user.lockedUntil > new Date())
      throw this.lockedError();
  }

  private assertCanSignIn(user: UserWithRoles): void {
    if (user.status === 'pending_verification') {
      throw new ForbiddenException(
        'Confirm your e-mail address first. We sent you a link.',
      );
    }
    if (user.status === 'blocked')
      throw new ForbiddenException(
        'This account is blocked. Contact the platform operator.',
      );
  }

  private lockedError(): HttpException {
    return new HttpException(
      `Too many failed attempts. The account is locked for ${LOCK_MINUTES} minutes.`,
      HttpStatus.LOCKED,
    );
  }

  private async sendVerificationEmail(user: UserWithRoles): Promise<void> {
    const token = await this.userTokens.issue(user.id, 'email_verification');
    await this.mailer.send(
      verificationEmail({
        to: user.email,
        fullName: user.fullName,
        link: `${this.config.APP_URL}/verify-email?token=${token}`,
      }),
    );
  }
}
