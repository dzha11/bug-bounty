import { createTestApp, type TestApp } from './helpers.js';

describe('Health (e2e)', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp();
  });

  afterAll(async () => {
    await t.close();
  });

  it('GET /api/health is public', () => {
    return t.http().get('/api/health').expect(200).expect({ status: 'ok', service: 'cyberhunt-backend' });
  });
});
