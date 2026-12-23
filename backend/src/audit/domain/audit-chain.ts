import { createHash } from 'node:crypto';

/**
 * Hash chain of the audit log (NFR-03). Pure functions: no database, no NestJS.
 *
 *   hash(n) = SHA-256( canonical JSON of { seq, occurredAt, actorId, action, subjectType,
 *                                          subjectId, ip, details, prevHash = hash(n - 1) } )
 *
 * The first record links to GENESIS_HASH. Because every hash covers the previous one, a
 * change to any field of any record, a deleted record or a record inserted in the middle
 * changes every later hash, so verification finds the first record that doesn't match.
 */
export const GENESIS_HASH = '0'.repeat(64);

export interface AuditRecord {
  seq: number;
  occurredAt: Date;
  actorId: string | null;
  action: string;
  subjectType: string | null;
  subjectId: string | null;
  ip: string | null;
  details: Record<string, unknown> | null;
  prevHash: string;
}

export interface HashedAuditRecord extends AuditRecord {
  hash: string;
}

/**
 * JSON with object keys sorted at every level, so the same data always gives the same text.
 * PostgreSQL jsonb doesn't keep key order, so the hash can't depend on it.
 */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    const text = JSON.stringify(value);
    if (text === undefined) throw new TypeError('Value is not JSON');
    return text;
  }
  if (value instanceof Date) return JSON.stringify(value.toISOString());
  if (Array.isArray(value))
    return `[${value.map((v) => canonicalJson(v ?? null)).join(',')}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`).join(',')}}`;
}

export function hashAuditRecord(record: AuditRecord): string {
  const payload = canonicalJson({
    seq: record.seq,
    occurredAt: record.occurredAt.toISOString(),
    actorId: record.actorId,
    action: record.action,
    subjectType: record.subjectType,
    subjectId: record.subjectId,
    ip: record.ip,
    details: record.details,
    prevHash: record.prevHash,
  });
  return createHash('sha256').update(payload, 'utf8').digest('hex');
}

/** The next record of the chain, after `previous` (or the first one, if there is none). */
export function chainNext(
  previous: Pick<HashedAuditRecord, 'seq' | 'hash'> | null,
  data: Omit<AuditRecord, 'seq' | 'prevHash'>,
): HashedAuditRecord {
  const record: AuditRecord = {
    ...data,
    seq: (previous?.seq ?? 0) + 1,
    prevHash: previous?.hash ?? GENESIS_HASH,
  };
  return { ...record, hash: hashAuditRecord(record) };
}

export type ChainBreak =
  | 'sequence_gap' // a record is missing, or seq was changed
  | 'prev_hash_mismatch' // the link to the previous record was changed
  | 'hash_mismatch'; // a field of this record was changed

export interface ChainState {
  /** The last record that checked out, or null before the first one. */
  last: Pick<HashedAuditRecord, 'seq' | 'hash'> | null;
  checked: number;
}

export const initialChainState: ChainState = { last: null, checked: 0 };

/**
 * Checks the next record against the chain so far. Records must come in seq order.
 * Works in batches: pass the returned state on to the next call.
 */
export function verifyNext(
  state: ChainState,
  record: HashedAuditRecord,
):
  | { ok: true; state: ChainState }
  | { ok: false; seq: number; reason: ChainBreak } {
  const expectedSeq = (state.last?.seq ?? 0) + 1;
  if (record.seq !== expectedSeq)
    return { ok: false, seq: expectedSeq, reason: 'sequence_gap' };
  if (record.prevHash !== (state.last?.hash ?? GENESIS_HASH))
    return { ok: false, seq: record.seq, reason: 'prev_hash_mismatch' };
  if (record.hash !== hashAuditRecord(record))
    return { ok: false, seq: record.seq, reason: 'hash_mismatch' };
  return {
    ok: true,
    state: {
      last: { seq: record.seq, hash: record.hash },
      checked: state.checked + 1,
    },
  };
}
