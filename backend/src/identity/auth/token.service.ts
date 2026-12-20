import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { and, eq, isNull } from 'drizzle-orm';
import { randomToken, sha256 } from '../../common/crypto/tokens.js';
import { ENV, type Env } from '../../config/env.js';
import { DB, type Database } from '../../database/database.module.js';
import { refreshTokens } from '../../database/schema/index.js';

const ISSUER = 'cyberhunt-api';
const AUDIENCE = 'cyberhunt-web';

/**
 * typ "access": the API bearer token, short-lived (15 min).
 * typ "mfa": proves the password was correct; only accepted by the 2FA endpoints (5 min).
 */
export type TokenType = 'access' | 'mfa';
interface Claims {
  sub: string;
  typ: TokenType;
}

export interface ClientInfo {
  ip?: string | null;
  userAgent?: string | null;
}

export type RefreshResult =
  | { ok: true; userId: string; token: string; expiresAt: Date }
  | { ok: false; reason: 'unknown' | 'expired' | 'reused'; userId?: string };

@Injectable()
export class TokenService {
  constructor(
    private readonly jwt: JwtService,
    @Inject(ENV) private readonly config: Env,
    @Inject(DB) private readonly db: Database,
  ) {}

  signAccessToken(userId: string): Promise<string> {
    return this.sign(userId, 'access', this.config.ACCESS_TOKEN_TTL_SECONDS);
  }

  signMfaToken(userId: string): Promise<string> {
    return this.sign(userId, 'mfa', this.config.MFA_TOKEN_TTL_SECONDS);
  }

  /** Returns the user id, or null if the token is invalid, expired or of another type. */
  async verify(token: string, typ: TokenType): Promise<string | null> {
    try {
      const claims = await this.jwt.verifyAsync<Claims>(token, {
        secret: this.config.JWT_SECRET,
        algorithms: ['HS256'],
        issuer: ISSUER,
        audience: AUDIENCE,
      });
      return claims.typ === typ && typeof claims.sub === 'string'
        ? claims.sub
        : null;
    } catch {
      return null;
    }
  }

  /** Starts a new refresh token family (a new login session). */
  issueRefreshToken(
    userId: string,
    client: ClientInfo,
    familyId: string = randomUUID(),
  ) {
    return this.insertRefreshToken(this.db, userId, familyId, client);
  }

  /**
   * Rotates a refresh token: the presented one is revoked and a new one in the same family
   * is returned. A revoked token presented again means it was copied, so the whole family
   * (that session on every device holding it) is revoked.
   */
  async rotateRefreshToken(
    token: string,
    client: ClientInfo,
  ): Promise<RefreshResult> {
    return this.db.transaction(async (tx) => {
      const [current] = await tx
        .select()
        .from(refreshTokens)
        .where(eq(refreshTokens.tokenHash, sha256(token)))
        .for('update');
      if (!current) return { ok: false, reason: 'unknown' } as const;
      if (current.revokedAt) {
        await tx
          .update(refreshTokens)
          .set({ revokedAt: new Date() })
          .where(
            and(
              eq(refreshTokens.familyId, current.familyId),
              isNull(refreshTokens.revokedAt),
            ),
          );
        return { ok: false, reason: 'reused', userId: current.userId } as const;
      }
      if (current.expiresAt <= new Date())
        return {
          ok: false,
          reason: 'expired',
          userId: current.userId,
        } as const;

      const next = await this.insertRefreshToken(
        tx,
        current.userId,
        current.familyId,
        client,
      );
      await tx
        .update(refreshTokens)
        .set({ revokedAt: new Date(), replacedById: next.id })
        .where(eq(refreshTokens.id, current.id));
      return {
        ok: true,
        userId: current.userId,
        token: next.token,
        expiresAt: next.expiresAt,
      } as const;
    });
  }

  /** Logout: revokes the family of the presented token. Returns its user id, if found. */
  async revokeFamilyOf(token: string): Promise<string | null> {
    const [current] = await this.db
      .select()
      .from(refreshTokens)
      .where(eq(refreshTokens.tokenHash, sha256(token)));
    if (!current) return null;
    await this.db
      .update(refreshTokens)
      .set({ revokedAt: new Date() })
      .where(
        and(
          eq(refreshTokens.familyId, current.familyId),
          isNull(refreshTokens.revokedAt),
        ),
      );
    return current.userId;
  }

  /** Signs the user out everywhere (blocking, role change). */
  async revokeAllForUser(userId: string): Promise<void> {
    await this.db
      .update(refreshTokens)
      .set({ revokedAt: new Date() })
      .where(
        and(eq(refreshTokens.userId, userId), isNull(refreshTokens.revokedAt)),
      );
  }

  private async insertRefreshToken(
    db: Pick<Database, 'insert'>,
    userId: string,
    familyId: string,
    client: ClientInfo,
  ) {
    const token = randomToken();
    const expiresAt = new Date(
      Date.now() + this.config.REFRESH_TOKEN_TTL_DAYS * 24 * 3600 * 1000,
    );
    const [row] = await db
      .insert(refreshTokens)
      .values({
        userId,
        familyId,
        tokenHash: sha256(token),
        expiresAt,
        ip: client.ip?.slice(0, 64) ?? null,
        userAgent: client.userAgent?.slice(0, 512) ?? null,
      })
      .returning({ id: refreshTokens.id });
    return { id: row.id, token, expiresAt };
  }

  private sign(
    userId: string,
    typ: TokenType,
    ttlSeconds: number,
  ): Promise<string> {
    return this.jwt.signAsync({ typ } satisfies Omit<Claims, 'sub'>, {
      secret: this.config.JWT_SECRET,
      algorithm: 'HS256',
      subject: userId,
      issuer: ISSUER,
      audience: AUDIENCE,
      expiresIn: ttlSeconds,
      jwtid: randomUUID(),
    });
  }
}
