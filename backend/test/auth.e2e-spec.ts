import { eq } from 'drizzle-orm';
import { refreshTokens, users } from '../src/database/schema/index.js';
import {
  createTestApp,
  forgetTotpReplay,
  onboardResearcher,
  refreshCookie,
  registration,
  STRONG_PASSWORD,
  tokenFromMail,
  totpCode,
  userWithRoles,
  type TestApp,
} from './helpers.js';

let t: TestApp;
beforeAll(async () => {
  t = await createTestApp();
});
afterAll(async () => {
  await t.close();
});

function passwordStep(email: string, password = STRONG_PASSWORD) {
  return t.http().post('/api/auth/login').send({ email, password });
}

describe('FR-01 registration', () => {
  it('registers a researcher and stores no plain password', async () => {
    const body = registration();
    const res = await t
      .http()
      .post('/api/auth/register')
      .send(body)
      .expect(201);
    expect(res.body.message).toMatch(/check your e-mail/i);

    const [row] = await t.db
      .select()
      .from(users)
      .where(eq(users.email, body.email));
    expect(row.status).toBe('pending_verification');
    expect(row.phone).toBe('+77011234567');
    expect(row.passwordHash).toMatch(/^\$argon2id\$/);
    expect(row.passwordHash).not.toContain(body.password);
  });

  it('AC1: rejects an IIN with a wrong check digit', async () => {
    const res = await t
      .http()
      .post('/api/auth/register')
      .send(registration({ iin: '990101300123' }))
      .expect(400);
    expect(res.body.issues[0].path).toBe('iin');
  });

  it('AC2: login is impossible before the e-mail is confirmed, and works after', async () => {
    const body = registration();
    await t.http().post('/api/auth/register').send(body).expect(201);
    const before = await passwordStep(body.email).expect(403);
    expect(before.body.message).toMatch(/confirm your e-mail/i);

    const token = tokenFromMail(t.mailer, body.email);
    await t.http().post('/api/auth/verify-email').send({ token }).expect(200);
    await passwordStep(body.email).expect(200);
    // the link works only once
    await t.http().post('/api/auth/verify-email').send({ token }).expect(400);
  });

  it('AC3: rejects a duplicate e-mail (any letter case) and a duplicate IIN', async () => {
    const body = registration();
    await t.http().post('/api/auth/register').send(body).expect(201);
    await t
      .http()
      .post('/api/auth/register')
      .send(registration({ email: body.email.toUpperCase() }))
      .expect(409);
    await t
      .http()
      .post('/api/auth/register')
      .send(registration({ iin: body.iin }))
      .expect(409);
  });

  it('AC4: rejects short and breached passwords', async () => {
    const short = await t
      .http()
      .post('/api/auth/register')
      .send(registration({ password: 'Short-pass1' }))
      .expect(400);
    expect(short.body.issues[0].message).toMatch(/at least 12/);
    const breached = await t
      .http()
      .post('/api/auth/register')
      .send(registration({ password: 'qwerty123456' }))
      .expect(400);
    expect(breached.body.issues[0].message).toMatch(/breached/);
  });

  it('ignores fields a client must not set (mass assignment)', async () => {
    const body = registration({ roles: ['admin'], status: 'active' });
    await t.http().post('/api/auth/register').send(body).expect(201);
    const created = await t.db
      .select()
      .from(users)
      .where(eq(users.email, body.email));
    expect(created[0].status).toBe('pending_verification');
    await passwordStep(body.email).expect(403);
  });

  it('resend-verification gives the same answer for unknown e-mails', async () => {
    const res = await t
      .http()
      .post('/api/auth/resend-verification')
      .send({ email: 'nobody@cyberhunt.test' })
      .expect(202);
    expect(res.body.message).toMatch(/if the account exists/i);
  });
});

describe('FR-02 login with TOTP 2FA', () => {
  it('AC1 + AC4: first login sets up 2FA with a QR code, one valid code activates it and returns recovery codes', async () => {
    const r = await onboardResearcher(t);
    expect(r.accessToken).toBeTruthy();
    expect(r.recoveryCodes).toHaveLength(10);
    expect(r.cookie).toMatch(/^ch_refresh=/);

    const me = await t
      .http()
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${r.accessToken}`)
      .expect(200);
    expect(me.body).toMatchObject({
      email: r.email,
      roles: ['researcher'],
      twoFactorEnabled: true,
    });
    expect(me.body.iin).toMatch(/^\d{4}\*{6}\d{2}$/); // NFR-13
    expect(me.body.permissions).toContain('reports:create');
  });

  it('the setup response contains a scannable QR code', async () => {
    const body = registration();
    await t.http().post('/api/auth/register').send(body).expect(201);
    await t
      .http()
      .post('/api/auth/verify-email')
      .send({ token: tokenFromMail(t.mailer, body.email) });
    const login = await passwordStep(body.email).expect(200);
    expect(login.body.next).toBe('setup_totp');
    const setup = await t
      .http()
      .post('/api/auth/2fa/setup')
      .send({ mfaToken: login.body.mfaToken })
      .expect(200);
    expect(setup.body.qrCodeDataUrl).toMatch(/^data:image\/png;base64,/);
    expect(setup.body.otpauthUri).toMatch(/^otpauth:\/\/totp\//);
    // the secret is stored encrypted, not in plain text (NFR-02)
    const [row] = await t.db
      .select()
      .from(users)
      .where(eq(users.email, body.email));
    expect(row.totpSecretEnc).not.toContain(setup.body.secret);
  });

  it('a wrong code does not activate 2FA', async () => {
    const body = registration();
    await t.http().post('/api/auth/register').send(body).expect(201);
    await t
      .http()
      .post('/api/auth/verify-email')
      .send({ token: tokenFromMail(t.mailer, body.email) });
    const login = await passwordStep(body.email).expect(200);
    await t
      .http()
      .post('/api/auth/2fa/setup')
      .send({ mfaToken: login.body.mfaToken })
      .expect(200);
    await t
      .http()
      .post('/api/auth/2fa/activate')
      .send({ mfaToken: login.body.mfaToken, code: '000000' })
      .expect(401);
  });

  it('AC2: the password alone gives no session, and a wrong TOTP code fails', async () => {
    const r = await onboardResearcher(t);
    const login = await passwordStep(r.email).expect(200);
    expect(login.body).toEqual({ mfaToken: expect.any(String), next: 'totp' });
    expect(refreshCookie(login)).toBeUndefined();

    // the mfa token is not an access token
    await t
      .http()
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${login.body.mfaToken}`)
      .expect(401);
    await t
      .http()
      .post('/api/auth/login/2fa')
      .send({ mfaToken: login.body.mfaToken, code: '123456' })
      .expect(401);
    await t
      .http()
      .post('/api/auth/login/2fa')
      .send({ mfaToken: login.body.mfaToken })
      .expect(400);
  });

  it('a valid TOTP code gives a session, and the same code cannot be used twice', async () => {
    const r = await onboardResearcher(t);
    await forgetTotpReplay(t, r.email);
    const code = await totpCode(r.secret);
    const login = await passwordStep(r.email).expect(200);
    const ok = await t
      .http()
      .post('/api/auth/login/2fa')
      .send({ mfaToken: login.body.mfaToken, code })
      .expect(200);
    expect(ok.body).toMatchObject({ tokenType: 'Bearer', expiresIn: 900 });
    expect(refreshCookie(ok)).toBeDefined();

    const again = await passwordStep(r.email).expect(200);
    await t
      .http()
      .post('/api/auth/login/2fa')
      .send({ mfaToken: again.body.mfaToken, code })
      .expect(401);
  });

  it('a recovery code works exactly once', async () => {
    const r = await onboardResearcher(t);
    const [code] = r.recoveryCodes;
    const first = await passwordStep(r.email).expect(200);
    await t
      .http()
      .post('/api/auth/login/2fa')
      .send({ mfaToken: first.body.mfaToken, recoveryCode: code.toLowerCase() })
      .expect(200);
    const second = await passwordStep(r.email).expect(200);
    await t
      .http()
      .post('/api/auth/login/2fa')
      .send({ mfaToken: second.body.mfaToken, recoveryCode: code })
      .expect(401);
  });

  it('a wrong password gives the same answer as an unknown e-mail', async () => {
    const r = await onboardResearcher(t);
    const wrong = await passwordStep(r.email, 'Wrong-password-123').expect(401);
    const unknown = await passwordStep('nobody-here@cyberhunt.test').expect(
      401,
    );
    expect(wrong.body.message).toBe(unknown.body.message);
  });

  it('AC3: 5 failed attempts lock the account for 15 minutes, even with the right password after', async () => {
    const r = await onboardResearcher(t);
    for (let i = 0; i < 4; i++)
      await passwordStep(r.email, `Wrong-password-${i}xx`).expect(401);
    await passwordStep(r.email, 'Wrong-password-5xx').expect(423);
    const locked = await passwordStep(r.email).expect(423);
    expect(locked.body.message).toMatch(/15 minutes/);

    const [row] = await t.db
      .select()
      .from(users)
      .where(eq(users.email, r.email));
    const minutes = (row.lockedUntil!.getTime() - Date.now()) / 60_000;
    expect(minutes).toBeGreaterThan(14);
    expect(minutes).toBeLessThanOrEqual(15);

    // when the lock expires, the right password works again
    await t.db
      .update(users)
      .set({ lockedUntil: new Date(Date.now() - 1000) })
      .where(eq(users.email, r.email));
    await passwordStep(r.email).expect(200);
  });

  it('AC3: failed TOTP codes count towards the lockout too', async () => {
    const r = await onboardResearcher(t);
    const login = await passwordStep(r.email).expect(200);
    for (let i = 0; i < 4; i++) {
      await t
        .http()
        .post('/api/auth/login/2fa')
        .send({ mfaToken: login.body.mfaToken, code: '000000' })
        .expect(401);
    }
    await t
      .http()
      .post('/api/auth/login/2fa')
      .send({ mfaToken: login.body.mfaToken, code: '000000' })
      .expect(423);
    await forgetTotpReplay(t, r.email);
    await t
      .http()
      .post('/api/auth/login/2fa')
      .send({ mfaToken: login.body.mfaToken, code: await totpCode(r.secret) })
      .expect(423);
  });

  it('a successful login resets the failed attempt counter', async () => {
    const r = await onboardResearcher(t);
    for (let i = 0; i < 3; i++)
      await passwordStep(r.email, `Wrong-password-${i}xx`).expect(401);
    await forgetTotpReplay(t, r.email);
    const login = await passwordStep(r.email).expect(200);
    await t
      .http()
      .post('/api/auth/login/2fa')
      .send({ mfaToken: login.body.mfaToken, code: await totpCode(r.secret) })
      .expect(200);
    const [row] = await t.db
      .select()
      .from(users)
      .where(eq(users.email, r.email));
    expect(row.failedLoginCount).toBe(0);
  });
});

describe('session: refresh token rotation and logout', () => {
  it('refresh returns a new access token and rotates the cookie', async () => {
    const r = await onboardResearcher(t);
    const res = await t
      .http()
      .post('/api/auth/refresh')
      .set('Cookie', r.cookie)
      .expect(200);
    expect(res.body.accessToken).toBeTruthy();
    const next = refreshCookie(res);
    expect(next).toBeDefined();
    expect(next).not.toBe(r.cookie);
    const header = (res.headers['set-cookie'] as unknown as string[]).join(';');
    expect(header).toMatch(/HttpOnly/);
    expect(header).toMatch(/SameSite=Strict/);
    expect(header).toMatch(/Path=\/api\/auth/);
  });

  it('reusing an old refresh token revokes the whole session (theft detection)', async () => {
    const r = await onboardResearcher(t);
    const rotated = await t
      .http()
      .post('/api/auth/refresh')
      .set('Cookie', r.cookie)
      .expect(200);
    const current = refreshCookie(rotated)!;

    await t
      .http()
      .post('/api/auth/refresh')
      .set('Cookie', r.cookie)
      .expect(401); // stolen copy
    await t.http().post('/api/auth/refresh').set('Cookie', current).expect(401); // legit one is revoked too
  });

  it('logout revokes the refresh token', async () => {
    const r = await onboardResearcher(t);
    await t.http().post('/api/auth/logout').set('Cookie', r.cookie).expect(204);
    await t
      .http()
      .post('/api/auth/refresh')
      .set('Cookie', r.cookie)
      .expect(401);
  });

  it('refresh without a cookie fails', async () => {
    await t.http().post('/api/auth/refresh').expect(401);
  });

  it('stores refresh tokens only as hashes', async () => {
    const r = await onboardResearcher(t);
    const raw = decodeURIComponent(r.cookie.split('=')[1]);
    const rows = await t.db.select().from(refreshTokens);
    expect(rows.some((row) => row.tokenHash === raw)).toBe(false);
    expect(rows.every((row) => /^[0-9a-f]{64}$/.test(row.tokenHash))).toBe(
      true,
    );
  });
});

describe('blocked users', () => {
  it('a blocked user loses access immediately and cannot sign in', async () => {
    const r = await onboardResearcher(t);
    const admin = await userWithRoles(t, ['admin']);
    const [row] = await t.db
      .select()
      .from(users)
      .where(eq(users.email, r.email));

    await t
      .http()
      .post(`/api/users/${row.id}/block`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ reason: 'Tested out of scope systems' })
      .expect(200);

    await t
      .http()
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${r.accessToken}`)
      .expect(401);
    await t
      .http()
      .post('/api/auth/refresh')
      .set('Cookie', r.cookie)
      .expect(401);
    const login = await passwordStep(r.email).expect(403);
    expect(login.body.message).toMatch(/blocked/);
  });
});
