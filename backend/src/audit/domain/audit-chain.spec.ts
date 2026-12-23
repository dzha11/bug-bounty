import { describe, expect, it } from 'vitest';
import {
  canonicalJson,
  chainNext,
  GENESIS_HASH,
  hashAuditRecord,
  initialChainState,
  verifyNext,
  type ChainState,
  type HashedAuditRecord,
} from './audit-chain.js';

const at = new Date('2026-12-23T10:00:00.000Z');
const event = (
  action: string,
  details: Record<string, unknown> | null = null,
) => ({
  occurredAt: at,
  actorId: '6f1c7f0e-8d7a-4c39-9a3b-0d5f2b1e4a10',
  action,
  subjectType: 'user',
  subjectId: '0b7f3c9e-2a41-4f6d-8e5a-9c1d2b3a4f50',
  ip: '203.0.113.7',
  details,
});

function buildChain(n: number): HashedAuditRecord[] {
  const chain: HashedAuditRecord[] = [];
  for (let i = 0; i < n; i++)
    chain.push(
      chainNext(chain.at(-1) ?? null, event(`test.event_${i}`, { i })),
    );
  return chain;
}

function verifyAll(records: HashedAuditRecord[]) {
  let state: ChainState = initialChainState;
  for (const r of records) {
    const result = verifyNext(state, r);
    if (!result.ok) return result;
    state = result.state;
  }
  return { ok: true as const, state };
}

describe('canonicalJson', () => {
  it('sorts keys at every level, so key order does not change the text', () => {
    expect(
      canonicalJson({ b: 1, a: { d: [1, { z: 1, y: 2 }], c: null } }),
    ).toBe('{"a":{"c":null,"d":[1,{"y":2,"z":1}]},"b":1}');
    expect(canonicalJson({ a: 1, b: 2 })).toBe(canonicalJson({ b: 2, a: 1 }));
  });

  it('drops undefined values like JSON does', () => {
    expect(canonicalJson({ a: undefined, b: 1 })).toBe('{"b":1}');
  });
});

describe('audit hash chain (NFR-03)', () => {
  it('the first record links to the genesis hash and has seq 1', () => {
    const first = chainNext(null, event('auth.login_succeeded'));
    expect(first.seq).toBe(1);
    expect(first.prevHash).toBe(GENESIS_HASH);
    expect(first.hash).toMatch(/^[0-9a-f]{64}$/);
  });

  it('each record links to the hash of the previous one', () => {
    const [a, b, c] = buildChain(3);
    expect(b.prevHash).toBe(a.hash);
    expect(c.prevHash).toBe(b.hash);
    expect(c.seq).toBe(3);
  });

  it('the same input always gives the same hash', () => {
    const one = chainNext(null, event('x', { b: 2, a: 1 }));
    const two = chainNext(null, event('x', { a: 1, b: 2 }));
    expect(one.hash).toBe(two.hash);
  });

  it('a valid chain verifies', () => {
    const result = verifyAll(buildChain(20));
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.state.checked).toBe(20);
  });

  it.each([
    ['action', { action: 'auth.login_failed' }],
    ['actor', { actorId: null }],
    ['ip', { ip: '198.51.100.1' }],
    ['details', { details: { i: 999 } }],
    ['time', { occurredAt: new Date(at.getTime() + 1) }],
  ])(
    'changing the %s of a record breaks the chain at that record',
    (_, change) => {
      const chain = buildChain(5);
      chain[2] = { ...chain[2], ...change };
      expect(verifyAll(chain)).toEqual({
        ok: false,
        seq: 3,
        reason: 'hash_mismatch',
      });
    },
  );

  it('re-hashing a changed record still breaks the link to the next one', () => {
    const chain = buildChain(5);
    const forged = { ...chain[2], details: { i: 999 } };
    chain[2] = { ...forged, hash: hashAuditRecord(forged) };
    expect(verifyAll(chain)).toEqual({
      ok: false,
      seq: 4,
      reason: 'prev_hash_mismatch',
    });
  });

  it('a deleted record is detected', () => {
    const chain = buildChain(5);
    chain.splice(1, 1);
    expect(verifyAll(chain)).toEqual({
      ok: false,
      seq: 2,
      reason: 'sequence_gap',
    });
  });

  it('a record inserted in the middle is detected', () => {
    const chain = buildChain(5);
    const fake = chainNext(chain[1], event('fake.event'));
    chain.splice(2, 0, fake);
    expect(verifyAll(chain)).toMatchObject({ ok: false, seq: 4 });
  });
});
