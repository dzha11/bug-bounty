import { describe, expect, it } from 'vitest';
import { loadEnv } from './env.js';

const base = {
  DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
  JWT_SECRET: 'a-real-secret-that-nobody-else-knows-0123456789',
  DATA_ENCRYPTION_KEY: Buffer.alloc(32, 1).toString('base64'),
};

describe('loadEnv', () => {
  it('accepts a valid configuration', () => {
    const config = loadEnv(base);
    expect(config.TRUST_PROXY_HOPS).toBe(0);
    expect(config.COOKIE_SECURE).toBe(false);
  });

  it('production turns on secure cookies and turns off Swagger by default', () => {
    const config = loadEnv({ ...base, NODE_ENV: 'production' });
    expect(config.COOKIE_SECURE).toBe(true);
    expect(config.SWAGGER_ENABLED).toBe(false);
  });

  it('production refuses the example JWT_SECRET from .env.example', () => {
    expect(() =>
      loadEnv({
        ...base,
        NODE_ENV: 'production',
        JWT_SECRET: 'dev-only-jwt-secret-change-me-0123456789abcdef',
      }),
    ).toThrow(/JWT_SECRET: uses the example value/);
  });

  it('production refuses the example DATA_ENCRYPTION_KEY from .env.example', () => {
    expect(() =>
      loadEnv({
        ...base,
        NODE_ENV: 'production',
        DATA_ENCRYPTION_KEY: 'ZGV2LW9ubHkta2V5LWNoYW5nZS1tZS0wMTIzNDU2Nzg=',
      }),
    ).toThrow(/DATA_ENCRYPTION_KEY: uses the example value/);
  });

  it('the example secrets are allowed outside production', () => {
    expect(() =>
      loadEnv({
        ...base,
        JWT_SECRET: 'dev-only-jwt-secret-change-me-0123456789abcdef',
      }),
    ).not.toThrow();
  });

  it('ALLOW_EXAMPLE_SECRETS=true lets the local Docker stack start', () => {
    expect(() =>
      loadEnv({
        ...base,
        NODE_ENV: 'production',
        ALLOW_EXAMPLE_SECRETS: 'true',
        JWT_SECRET: 'dev-only-jwt-secret-change-me-0123456789abcdef',
      }),
    ).not.toThrow();
  });

  it('TRUST_PROXY_HOPS is limited to a small number', () => {
    expect(loadEnv({ ...base, TRUST_PROXY_HOPS: '1' }).TRUST_PROXY_HOPS).toBe(
      1,
    );
    expect(() => loadEnv({ ...base, TRUST_PROXY_HOPS: '99' })).toThrow();
  });
});
