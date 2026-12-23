import { sql } from 'drizzle-orm';
import {
  bigint,
  char,
  check,
  index,
  jsonb,
  pgTable,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

/**
 * Append-only, tamper-evident audit log (FR-29, NFR-03).
 *
 * Every row stores the SHA-256 hash of the previous row (prev_hash) and its own hash over
 * all of its fields (see src/audit/domain/audit-chain.ts). Changing, deleting or inserting a
 * row in the middle breaks the chain, and GET /api/audit/verify finds where.
 * The migration also adds a trigger that rejects UPDATE, DELETE and TRUNCATE, and takes those
 * rights away from the API's database user.
 */
export const auditLog = pgTable(
  'audit_log',
  {
    /** 1, 2, 3, ... without gaps. Assigned by the application under a lock, so no sequence. */
    seq: bigint({ mode: 'number' }).primaryKey(),
    occurredAt: timestamp({ withTimezone: true, mode: 'date' }).notNull(),
    /** Who did it. Null for anonymous actions (failed login with an unknown e-mail). */
    actorId: uuid(),
    /** What happened, e.g. auth.login_succeeded, user.blocked, report.status_changed. */
    action: varchar({ length: 64 }).notNull(),
    /** What it happened to, e.g. user + id, report + id. */
    subjectType: varchar({ length: 32 }),
    subjectId: varchar({ length: 64 }),
    ip: varchar({ length: 64 }),
    details: jsonb().$type<Record<string, unknown>>(),
    prevHash: char({ length: 64 }).notNull(),
    hash: char({ length: 64 }).notNull().unique(),
  },
  (t) => [
    index('audit_log_actor_idx').on(t.actorId),
    index('audit_log_subject_idx').on(t.subjectType, t.subjectId),
    index('audit_log_action_idx').on(t.action),
    check('audit_log_seq_positive', sql`${t.seq} > 0`),
  ],
);

export type AuditLogRow = typeof auditLog.$inferSelect;
