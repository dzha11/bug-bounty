import { eq } from 'drizzle-orm';
import { users } from '../src/database/schema/index.js';
import {
  createTestApp,
  onboardResearcher,
  STRONG_PASSWORD,
  tokenFromMail,
  totpCode,
  uniqueEmail,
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

describe('staff accounts (admin)', () => {
  it('invites a staff member, who sets their own password and 2FA', async () => {
    const email = uniqueEmail('operator');
    const created = await t
      .http()
      .post('/api/users')
      .set(as(admin.token))
      .send({ fullName: 'Olzhas Operator', email, roles: ['operator'] })
      .expect(201);
    expect(created.body).toMatchObject({
      email,
      roles: ['operator'],
      status: 'pending_verification',
    });

    // cannot sign in before accepting the invite
    await t
      .http()
      .post('/api/auth/login')
      .send({ email, password: STRONG_PASSWORD })
      .expect(401);

    await t
      .http()
      .post('/api/auth/accept-invite')
      .send({
        token: tokenFromMail(t.mailer, email),
        password: STRONG_PASSWORD,
      })
      .expect(200);

    const login = await t
      .http()
      .post('/api/auth/login')
      .send({ email, password: STRONG_PASSWORD })
      .expect(200);
    expect(login.body.next).toBe('setup_totp');
    const setup = await t
      .http()
      .post('/api/auth/2fa/setup')
      .send({ mfaToken: login.body.mfaToken })
      .expect(200);
    const session = await t
      .http()
      .post('/api/auth/2fa/activate')
      .send({
        mfaToken: login.body.mfaToken,
        code: await totpCode(setup.body.secret),
      })
      .expect(200);
    const me = await t
      .http()
      .get('/api/auth/me')
      .set(as(session.body.accessToken))
      .expect(200);
    expect(me.body.roles).toEqual(['operator']);
    expect(me.body.permissions).toContain('reports:triage');
  });

  it('cannot create a researcher through the staff endpoint', async () => {
    await t
      .http()
      .post('/api/users')
      .set(as(admin.token))
      .send({
        fullName: 'Not Staff',
        email: uniqueEmail(),
        roles: ['researcher'],
      })
      .expect(400);
  });

  it('rejects conflicting roles (separation of duties)', async () => {
    const res = await t
      .http()
      .post('/api/users')
      .set(as(admin.token))
      .send({
        fullName: 'Agency Payer',
        email: uniqueEmail(),
        roles: ['agency', 'payment_committee'],
      })
      .expect(400);
    expect(res.body.message).toMatch(/separation of duties/);
  });

  it('changes roles of another user, but never your own', async () => {
    const other = await userWithRoles(t, ['operator']);
    const res = await t
      .http()
      .put(`/api/users/${other.user.id}/roles`)
      .set(as(admin.token))
      .send({ roles: ['operator', 'payment_committee'] })
      .expect(200);
    expect(res.body.roles).toEqual(['operator', 'payment_committee']);

    // the change applies to the existing token at once
    const me = await t
      .http()
      .get('/api/auth/me')
      .set(as(other.token))
      .expect(200);
    expect(me.body.permissions).toContain('payments:approve');

    await t
      .http()
      .put(`/api/users/${admin.user.id}/roles`)
      .set(as(admin.token))
      .send({ roles: ['admin', 'operator'] })
      .expect(403);
  });

  it('a removed role stops working immediately', async () => {
    const other = await userWithRoles(t, ['admin']);
    await t.http().get('/api/users').set(as(other.token)).expect(200);
    await t
      .http()
      .put(`/api/users/${other.user.id}/roles`)
      .set(as(admin.token))
      .send({ roles: ['operator'] })
      .expect(200);
    await t.http().get('/api/users').set(as(other.token)).expect(403);
  });

  it('lists users with masked IIN (NFR-13)', async () => {
    const r = await onboardResearcher(t);
    const res = await t
      .http()
      .get('/api/users?role=researcher&limit=100')
      .set(as(admin.token))
      .expect(200);
    const listed = res.body.items.find(
      (u: { email: string }) => u.email === r.email,
    );
    expect(listed.iin).toBe(`${r.iin.slice(0, 4)}******${r.iin.slice(10)}`);
    expect(JSON.stringify(res.body)).not.toContain(r.iin);
    expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|totpSecret/);
  });

  it('block needs a reason; unblock restores access', async () => {
    const r = await onboardResearcher(t);
    const [row] = await t.db
      .select()
      .from(users)
      .where(eq(users.email, r.email));
    await t
      .http()
      .post(`/api/users/${row.id}/block`)
      .set(as(admin.token))
      .send({})
      .expect(400);
    await t
      .http()
      .post(`/api/users/${row.id}/block`)
      .set(as(admin.token))
      .send({ reason: 'Spam reports' })
      .expect(200);
    await t
      .http()
      .post(`/api/users/${row.id}/unblock`)
      .set(as(admin.token))
      .expect(200);
    await t
      .http()
      .post('/api/auth/login')
      .send({ email: r.email, password: STRONG_PASSWORD })
      .expect(200);
  });

  it('an admin cannot block themselves', async () => {
    await t
      .http()
      .post(`/api/users/${admin.user.id}/block`)
      .set(as(admin.token))
      .send({ reason: 'Oops oops' })
      .expect(403);
  });

  it('returns 404 for an unknown user and 400 for a malformed id', async () => {
    await t
      .http()
      .get('/api/users/00000000-0000-4000-8000-000000000000')
      .set(as(admin.token))
      .expect(404);
    await t
      .http()
      .get('/api/users/not-a-uuid')
      .set(as(admin.token))
      .expect(400);
  });
});
