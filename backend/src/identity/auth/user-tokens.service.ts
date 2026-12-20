import { Inject, Injectable } from '@nestjs/common';
import { and, eq, gt, isNull } from 'drizzle-orm';
import { randomToken, sha256 } from '../../common/crypto/tokens.js';
import { DB, type Database } from '../../database/database.module.js';
import { userTokens } from '../../database/schema/index.js';

export type UserTokenPurpose = (typeof userTokens.$inferSelect)['purpose'];

const TTL_HOURS: Record<UserTokenPurpose, number> = {
  email_verification: 24,
  invite: 72,
};

/** Single-use tokens for e-mail links (confirmation, staff invitation). */
@Injectable()
export class UserTokensService {
  constructor(@Inject(DB) private readonly db: Database) {}

  /** Creates a new token and invalidates older unused ones with the same purpose. */
  async issue(userId: string, purpose: UserTokenPurpose): Promise<string> {
    const token = randomToken();
    await this.db.transaction(async (tx) => {
      await tx
        .update(userTokens)
        .set({ usedAt: new Date() })
        .where(
          and(
            eq(userTokens.userId, userId),
            eq(userTokens.purpose, purpose),
            isNull(userTokens.usedAt),
          ),
        );
      await tx.insert(userTokens).values({
        userId,
        purpose,
        tokenHash: sha256(token),
        expiresAt: new Date(Date.now() + TTL_HOURS[purpose] * 3600 * 1000),
      });
    });
    return token;
  }

  /** Marks the token used and returns its user id. Null if unknown, expired or already used. */
  async consume(
    token: string,
    purpose: UserTokenPurpose,
  ): Promise<string | null> {
    const [row] = await this.db
      .update(userTokens)
      .set({ usedAt: new Date() })
      .where(
        and(
          eq(userTokens.tokenHash, sha256(token)),
          eq(userTokens.purpose, purpose),
          isNull(userTokens.usedAt),
          gt(userTokens.expiresAt, new Date()),
        ),
      )
      .returning({ userId: userTokens.userId });
    return row?.userId ?? null;
  }
}
