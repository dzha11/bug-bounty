import { Inject, Injectable, Logger } from '@nestjs/common';
import { and, asc, desc, eq, gt, lt, sql, type SQL } from 'drizzle-orm';
import { DB, type Database } from '../database/database.module.js';
import { auditLog, type AuditLogRow } from '../database/schema/index.js';
import {
  chainNext,
  initialChainState,
  verifyNext,
  type ChainBreak,
  type ChainState,
} from './domain/audit-chain.js';

/** Any key of pg_advisory_xact_lock, unique to the audit log: serialises appends. */
const AUDIT_APPEND_LOCK = 4_117_001;
const VERIFY_BATCH = 1000;

export interface AuditEventInput {
  action: string;
  actorId?: string | null;
  subjectType?: string | null;
  subjectId?: string | null;
  ip?: string | null;
  details?: Record<string, unknown> | null;
}

export interface AuditQuery {
  limit: number;
  /** Cursor: only events with a smaller seq (the next page, newest first). */
  before?: number;
  action?: string;
  actorId?: string;
  subjectId?: string;
}

export type VerifyResult =
  | {
      valid: true;
      checkedEvents: number;
      lastSeq: number;
      lastHash: string | null;
    }
  | {
      valid: false;
      checkedEvents: number;
      brokenAtSeq: number;
      reason: ChainBreak;
    };

/**
 * Writes and checks the hash-chained audit log (FR-29, NFR-03).
 * There is no update or delete method: the table is append-only.
 */
@Injectable()
export class AuditLog {
  private readonly logger = new Logger('AuditLog');

  constructor(@Inject(DB) private readonly db: Database) {}

  /**
   * Appends one event. Appends are serialised by a transaction-level advisory lock, so two
   * requests can't both link to the same previous record. Pass `tx` to write the event in
   * the same transaction as the change it records (later: report status changes, payments),
   * so the change and its audit record are stored together or not at all.
   */
  async append(
    event: AuditEventInput,
    tx?: Pick<Database, 'execute' | 'select' | 'insert'>,
  ): Promise<AuditLogRow> {
    if (tx) return this.appendIn(tx, event);
    return this.db.transaction((t) => this.appendIn(t, event));
  }

  async list(query: AuditQuery): Promise<AuditLogRow[]> {
    const filters: SQL[] = [];
    if (query.before) filters.push(lt(auditLog.seq, query.before));
    if (query.action) filters.push(eq(auditLog.action, query.action));
    if (query.actorId) filters.push(eq(auditLog.actorId, query.actorId));
    if (query.subjectId) filters.push(eq(auditLog.subjectId, query.subjectId));
    return this.db
      .select()
      .from(auditLog)
      .where(filters.length ? and(...filters) : undefined)
      .orderBy(desc(auditLog.seq))
      .limit(query.limit);
  }

  /** Recomputes every hash from the first record on (NFR-03 AC1). Reads in batches. */
  async verify(): Promise<VerifyResult> {
    let state: ChainState = initialChainState;
    for (;;) {
      const batch = await this.db
        .select()
        .from(auditLog)
        .where(gt(auditLog.seq, state.last?.seq ?? 0))
        .orderBy(asc(auditLog.seq))
        .limit(VERIFY_BATCH);
      for (const row of batch) {
        const result = verifyNext(state, row);
        if (!result.ok) {
          this.logger.error(
            `Audit chain broken at seq ${result.seq}: ${result.reason}`,
          );
          return {
            valid: false,
            checkedEvents: state.checked,
            brokenAtSeq: result.seq,
            reason: result.reason,
          };
        }
        state = result.state;
      }
      if (batch.length < VERIFY_BATCH) break;
    }
    return {
      valid: true,
      checkedEvents: state.checked,
      lastSeq: state.last?.seq ?? 0,
      lastHash: state.last?.hash ?? null,
    };
  }

  private async appendIn(
    tx: Pick<Database, 'execute' | 'select' | 'insert'>,
    event: AuditEventInput,
  ): Promise<AuditLogRow> {
    await tx.execute(sql`select pg_advisory_xact_lock(${AUDIT_APPEND_LOCK})`);
    const [previous] = await tx
      .select({ seq: auditLog.seq, hash: auditLog.hash })
      .from(auditLog)
      .orderBy(desc(auditLog.seq))
      .limit(1);
    const record = chainNext(previous ?? null, {
      // JavaScript dates have millisecond precision; PostgreSQL stores them exactly.
      occurredAt: new Date(),
      actorId: event.actorId ?? null,
      action: event.action,
      subjectType: event.subjectType ?? null,
      subjectId: event.subjectId ?? null,
      ip: event.ip?.slice(0, 64) ?? null,
      details: event.details ?? null,
    });
    const [row] = await tx.insert(auditLog).values(record).returning();
    return row;
  }
}
