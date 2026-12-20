import { sql } from 'drizzle-orm';
import {
  bigint,
  char,
  check,
  index,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { ROLES } from '../../identity/domain/roles.js';

const timestamptz = (name?: string) =>
  name
    ? timestamp(name, { withTimezone: true, mode: 'date' })
    : timestamp({ withTimezone: true, mode: 'date' });

export const userRoleEnum = pgEnum('user_role', ROLES);
export const userStatusEnum = pgEnum('user_status', [
  'pending_verification',
  'active',
  'blocked',
]);
export const userTokenPurposeEnum = pgEnum('user_token_purpose', [
  'email_verification',
  'invite',
]);

export const users = pgTable(
  'users',
  {
    id: uuid().primaryKey().defaultRandom(),
    /** Stored lower-case, so the unique index is case-insensitive. */
    email: varchar({ length: 254 }).notNull().unique(),
    emailVerifiedAt: timestamptz(),
    /** Argon2id hash (PHC string). Null for an invited staff member until the invite is accepted. */
    passwordHash: text(),
    fullName: varchar({ length: 200 }).notNull(),
    /** Researchers only. Unique (FR-01 AC3). */
    iin: char({ length: 12 }).unique(),
    /** E.164, e.g. +77011234567. */
    phone: varchar({ length: 16 }),
    status: userStatusEnum().notNull().default('pending_verification'),
    blockedReason: text(),
    blockedAt: timestamptz(),

    /** FR-02 AC3: lockout after 5 failed attempts. */
    failedLoginCount: integer().notNull().default(0),
    lockedUntil: timestamptz(),

    /** AES-256-GCM ciphertext of the base32 TOTP secret. Set at setup, active once totpEnabledAt is set. */
    totpSecretEnc: text(),
    totpEnabledAt: timestamptz(),
    /** Last accepted TOTP time step, so a code can't be used twice (replay protection). */
    totpLastTimeStep: bigint({ mode: 'number' }),

    createdAt: timestamptz().notNull().defaultNow(),
    updatedAt: timestamptz()
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    index('users_status_idx').on(t.status),
    check('users_email_lowercase', sql`${t.email} = lower(${t.email})`),
    check('users_iin_digits', sql`${t.iin} ~ '^[0-9]{12}$'`),
    check(
      'users_blocked_has_reason',
      sql`${t.status} <> 'blocked' or ${t.blockedReason} is not null`,
    ),
  ],
);

export const userRoles = pgTable(
  'user_roles',
  {
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: userRoleEnum().notNull(),
    grantedBy: uuid().references(() => users.id, { onDelete: 'set null' }),
    grantedAt: timestamptz().notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.role] })],
);

/** One-time tokens sent by e-mail. Only the SHA-256 hash is stored. */
export const userTokens = pgTable(
  'user_tokens',
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    purpose: userTokenPurposeEnum().notNull(),
    tokenHash: char({ length: 64 }).notNull().unique(),
    expiresAt: timestamptz().notNull(),
    usedAt: timestamptz(),
    createdAt: timestamptz().notNull().defaultNow(),
  },
  (t) => [index('user_tokens_user_idx').on(t.userId)],
);

/**
 * Refresh tokens with rotation. Every refresh replaces the token with a new one in the same
 * family. If a token that was already replaced is used again, it was stolen, so the whole
 * family is revoked (OWASP / OAuth 2.0 Security BCP refresh token rotation).
 */
export const refreshTokens = pgTable(
  'refresh_tokens',
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    familyId: uuid().notNull(),
    tokenHash: char({ length: 64 }).notNull().unique(),
    expiresAt: timestamptz().notNull(),
    revokedAt: timestamptz(),
    replacedById: uuid(),
    createdAt: timestamptz().notNull().defaultNow(),
    userAgent: varchar({ length: 512 }),
    ip: varchar({ length: 64 }),
  },
  (t) => [
    index('refresh_tokens_user_idx').on(t.userId),
    index('refresh_tokens_family_idx').on(t.familyId),
    index('refresh_tokens_active_idx')
      .on(t.userId)
      .where(sql`${t.revokedAt} is null`),
  ],
);

/** FR-02 AC4: one-time recovery codes, stored as SHA-256 hashes. */
export const recoveryCodes = pgTable(
  'recovery_codes',
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    codeHash: char({ length: 64 }).notNull().unique(),
    usedAt: timestamptz(),
    createdAt: timestamptz().notNull().defaultNow(),
  },
  (t) => [index('recovery_codes_user_idx').on(t.userId)],
);

export type UserRow = typeof users.$inferSelect;
export type NewUserRow = typeof users.$inferInsert;
