import { sql } from 'drizzle-orm';
import { AuditLog } from '../src/audit/audit-log.service.js';
import {
  createTestApp,
  onboardResearcher,
  userWithRoles,
  type TestApp,
} from './helpers.js';

let t: TestApp;
let admin: Awaited<ReturnType<typeof userWithRoles>>;
beforeAll(async () => {
  t = await createTestApp();
  admin = await userWithRoles(t, ['admin']);
});
afterAll(async () => {
  await t.close();
});

const as = (token: string) => ({ Authorization: `Bearer ${token}` });

interface AuditItem {
  seq: number;
  action: string;
  actorId: string | null;
  subjectId: string | null;
  details: Record<string, unknown> | null;
}

async function events(query: Record<string, string | number>) {
  const res = await t
    .http()
    .get('/api/audit')
    .query(query)
    .set(as(admin.token))
    .expect(200);
  return res.body as { items: AuditItem[]; nextBefore: number | null };
}

async function verify() {
  return (
    await t.http().get('/api/audit/verify').set(as(admin.token)).expect(200)
  ).body as Record<string, unknown>;
}

/** Changes a row as the table owner, bypassing the append-only trigger (an "attacker" with DB access). */
async function tamper(seq: number, details: unknown) {
  await t.db.execute(sql`alter table audit_log disable trigger user`);
  try {
    await t.db.execute(
      sql`update audit_log set details = ${JSON.stringify(details)}::jsonb where seq = ${seq}`,
    );
  } finally {
    await t.db.execute(sql`alter table audit_log enable trigger user`);
  }
}

describe('FR-29: user actions are written to the audit log', () => {
  it('records registration, e-mail confirmation and the 2FA login of a researcher', async () => {
    const researcher = await onboardResearcher(t);
    const me = await t
      .http()
      .get('/api/auth/me')
      .set(as(researcher.accessToken))
      .expect(200);
    const { items } = await events({ subjectId: me.body.id, limit: 50 });
    expect(items.map((e) => e.action).reverse()).toEqual([
      'user.registered',
      'user.email_verified',
      'auth.login_password_ok',
      'auth.totp_enabled',
      'auth.login_succeeded',
    ]);
  });

  it('records a failed login with an unknown e-mail, without an actor', async () => {
    await t
      .http()
      .post('/api/auth/login')
      .send({ email: 'ghost@cyberhunt.test', password: 'wrong-password-123' })
      .expect(401);
    const { items } = await events({ action: 'auth.login_failed', limit: 1 });
    expect(items[0]).toMatchObject({
      actorId: null,
      details: { reason: 'unknown_email' },
    });
  });

  it('records a denied request with the user who made it', async () => {
    const researcher = await userWithRoles(t, ['researcher']);
    await t.http().get('/api/audit').set(as(researcher.token)).expect(403);
    const { items } = await events({ action: 'access.denied', limit: 1 });
    expect(items[0]).toMatchObject({
      actorId: researcher.user.id,
      details: { method: 'GET', path: '/api/audit' },
    });
  });

  it('pages newest first with a cursor', async () => {
    const first = await events({ limit: 2 });
    expect(first.items).toHaveLength(2);
    expect(first.items[0].seq).toBeGreaterThan(first.items[1].seq);
    expect(first.nextBefore).toBe(first.items[1].seq);
    const second = await events({ limit: 2, before: first.nextBefore! });
    expect(second.items[0].seq).toBe(first.items[1].seq - 1);
  });

  it('rejects an invalid filter with 400', async () => {
    await t
      .http()
      .get('/api/audit')
      .query({ action: 'DROP TABLE' })
      .set(as(admin.token))
      .expect(400);
  });
});

describe('NFR-03: the audit log is append-only and tamper-evident', () => {
  it('AC1: the verification endpoint confirms an intact chain', async () => {
    const result = await verify();
    expect(result).toMatchObject({ valid: true });
    const [latest] = (await events({ limit: 1 })).items;
    expect(result.lastSeq).toBe(latest.seq);
    expect(result.checkedEvents).toBe(latest.seq);
    expect(result.lastHash).toMatch(/^[0-9a-f]{64}$/);
  });

  it('the database rejects UPDATE, DELETE and TRUNCATE, even for the table owner', async () => {
    for (const statement of [
      sql`update audit_log set action = 'forged' where seq = 1`,
      sql`delete from audit_log where seq = 1`,
      sql`truncate audit_log`,
    ]) {
      await expect(t.db.execute(statement)).rejects.toMatchObject({
        cause: { message: expect.stringContaining('append-only') },
      });
    }
  });

  it('AC2: a row changed directly in the database makes verification fail at that row', async () => {
    const [target] = (await events({ limit: 1, before: 3 })).items; // seq 2
    try {
      await tamper(target.seq, { forged: true });
      expect(await verify()).toEqual({
        valid: false,
        checkedEvents: target.seq - 1,
        brokenAtSeq: target.seq,
        reason: 'hash_mismatch',
      });
    } finally {
      await tamper(target.seq, target.details);
    }
    // Restoring the original value makes the chain valid again: the hash covers the data.
    expect(await verify()).toMatchObject({ valid: true });
  });

  it('parallel requests still form one gapless chain', async () => {
    const audit = t.app.get(AuditLog);
    const before = (await events({ limit: 1 })).items[0].seq;
    const rows = await Promise.all(
      Array.from({ length: 25 }, (_, i) =>
        audit.append({ action: 'test.parallel', details: { i } }),
      ),
    );
    expect(rows.map((r) => r.seq).sort((a, b) => a - b)).toEqual(
      Array.from({ length: 25 }, (_, i) => before + i + 1),
    );
    expect(await verify()).toMatchObject({ valid: true });
  });
});
