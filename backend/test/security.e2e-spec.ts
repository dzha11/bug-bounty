import { createTestApp, type TestApp } from './helpers.js';

let t: TestApp;
const previous = process.env.AUTH_RATE_LIMIT_PER_MINUTE;

beforeAll(async () => {
  process.env.AUTH_RATE_LIMIT_PER_MINUTE = '3';
  t = await createTestApp();
});
afterAll(async () => {
  await t.close();
  process.env.AUTH_RATE_LIMIT_PER_MINUTE = previous;
});

describe('NFR-05 abuse protection', () => {
  it('AC1: too many login requests from one IP -> 429', async () => {
    const body = {
      email: 'nobody@cyberhunt.test',
      password: 'whatever-password',
    };
    for (let i = 0; i < 3; i++)
      await t.http().post('/api/auth/login').send(body).expect(401);
    await t.http().post('/api/auth/login').send(body).expect(429);
  });

  it('a fake X-Forwarded-For header does not reset the rate limit (TRUST_PROXY_HOPS=0)', async () => {
    await t
      .http()
      .post('/api/auth/login')
      .set('X-Forwarded-For', '203.0.113.77')
      .send({ email: 'nobody@cyberhunt.test', password: 'whatever-password' })
      .expect(429);
  });

  it('AC2: security headers are present', async () => {
    const res = await t.http().get('/api/health').expect(200);
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['strict-transport-security']).toMatch(/max-age=/);
    expect(res.headers['x-frame-options']).toBe('SAMEORIGIN');
    expect(res.headers['content-security-policy']).toBeDefined();
    expect(res.headers['x-powered-by']).toBeUndefined();
    // plain-http local stack: no forced HTTPS upgrade (Safari would break Swagger UI)
    expect(res.headers['content-security-policy']).not.toContain(
      'upgrade-insecure-requests',
    );
  });

  it('rejects malformed input with 400', async () => {
    await t
      .http()
      .post('/api/auth/register')
      .send({ email: 'not-an-email' })
      .expect(400);
  });
});
