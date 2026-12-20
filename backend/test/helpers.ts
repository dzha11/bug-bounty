import { randomInt, randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { DiscoveryModule } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { eq } from 'drizzle-orm';
import { generate } from 'otplib';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { DB, type Database } from '../src/database/database.module.js';
import { users } from '../src/database/schema/index.js';
import { TokenService } from '../src/identity/auth/token.service.js';
import { iinCheckDigit } from '../src/identity/domain/iin.js';
import type { Role } from '../src/identity/domain/roles.js';
import { InMemoryMailer, MAILER } from '../src/identity/mail/mailer.js';
import { UsersRepository } from '../src/identity/users/users.repository.js';

export const STRONG_PASSWORD = 'Steppe-Eagle-Over-Turkestan-42';

export interface TestApp {
  app: INestApplication<App>;
  http: () => ReturnType<typeof request>;
  mailer: InMemoryMailer;
  db: Database;
  close: () => Promise<void>;
}

export async function createTestApp(): Promise<TestApp> {
  const mailer = new InMemoryMailer();
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule, DiscoveryModule],
  })
    .overrideProvider(MAILER)
    .useValue(mailer)
    .compile();
  moduleRef.useLogger(false);
  const app = moduleRef.createNestApplication<INestApplication<App>>();
  configureApp(app);
  await app.init();
  return {
    app,
    http: () => request(app.getHttpServer()),
    mailer,
    db: app.get(DB),
    close: () => app.close(),
  };
}

let counter = 0;
export function uniqueEmail(prefix = 'user'): string {
  return `${prefix}-${Date.now()}-${++counter}@cyberhunt.test`;
}

/** A random valid IIN, so tests don't collide on the unique index. */
export function randomIin(): string {
  for (;;) {
    const first11 = `9${randomInt(0, 10)}0${randomInt(1, 10)}1${randomInt(0, 3)}${randomInt(1, 7)}${String(randomInt(0, 10_000)).padStart(4, '0')}`;
    const check = iinCheckDigit(first11);
    if (check !== null) return `${first11}${check}`;
  }
}

export function registration(overrides: Record<string, unknown> = {}) {
  return {
    fullName: 'Aru Researcher',
    iin: randomIin(),
    phone: '+7 701 123 45 67',
    email: uniqueEmail('researcher'),
    password: STRONG_PASSWORD,
    ...overrides,
  };
}

export function tokenFromMail(mailer: InMemoryMailer, email: string): string {
  const text = mailer.lastTo(email)?.text ?? '';
  const match = text.match(/token=([A-Za-z0-9_-]+)/);
  if (!match) throw new Error(`No token mailed to ${email}`);
  return match[1];
}

export function totpCode(secret: string, offsetSeconds = 0): Promise<string> {
  return generate({
    secret,
    epoch: Math.floor(Date.now() / 1000) + offsetSeconds,
  });
}

/** Tests sign in several times within 30 seconds; this lets the same time step be used again. */
export async function forgetTotpReplay(
  t: TestApp,
  email: string,
): Promise<void> {
  await t.db
    .update(users)
    .set({ totpLastTimeStep: null })
    .where(eq(users.email, email));
}

export function refreshCookie(res: {
  headers: Record<string, unknown>;
}): string | undefined {
  const cookies = (res.headers['set-cookie'] as string[] | undefined) ?? [];
  return cookies.find((c) => c.startsWith('ch_refresh='))?.split(';')[0];
}

/**
 * Full researcher onboarding through the API: register, confirm e-mail, log in, set up 2FA.
 * Returns everything later steps need.
 */
export async function onboardResearcher(
  t: TestApp,
  overrides: Record<string, unknown> = {},
) {
  const body = registration(overrides);
  await t.http().post('/api/auth/register').send(body).expect(201);
  await t
    .http()
    .post('/api/auth/verify-email')
    .send({ token: tokenFromMail(t.mailer, body.email) })
    .expect(200);
  const login = await t
    .http()
    .post('/api/auth/login')
    .send({ email: body.email, password: body.password })
    .expect(200);
  const setup = await t
    .http()
    .post('/api/auth/2fa/setup')
    .send({ mfaToken: login.body.mfaToken })
    .expect(200);
  const activated = await t
    .http()
    .post('/api/auth/2fa/activate')
    .send({
      mfaToken: login.body.mfaToken,
      code: await totpCode(setup.body.secret),
    })
    .expect(200);
  return {
    ...body,
    secret: setup.body.secret as string,
    accessToken: activated.body.accessToken as string,
    recoveryCodes: activated.body.recoveryCodes as string[],
    cookie: refreshCookie(activated)!,
  };
}

/** Inserts an active user with the given roles directly and returns a valid access token. */
export async function userWithRoles(t: TestApp, roles: Role[]) {
  const user = await t.app.get(UsersRepository).create(
    {
      email: uniqueEmail(roles.join('-') || 'noroles'),
      fullName: `Test ${roles.join(' ')}`,
      status: 'active',
      emailVerifiedAt: new Date(),
      iin: roles.includes('researcher') ? randomIin() : null,
    },
    roles,
  );
  return {
    user,
    token: await t.app.get(TokenService).signAccessToken(user.id),
  };
}

export { randomUUID };
