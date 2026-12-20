// Default settings for e2e tests. Real values from the environment (CI) win.
process.env.NODE_ENV ??= 'test';
process.env.DATABASE_URL ??=
  'postgresql://cyberhunt:cyberhunt-pass@localhost:5433/cyberhunt_test';
process.env.JWT_SECRET ??=
  'test-only-jwt-secret-that-is-long-enough-1234567890';
process.env.DATA_ENCRYPTION_KEY ??= Buffer.alloc(32, 7).toString('base64');
// Tests send many requests from one IP; the rate limit itself has its own test.
process.env.AUTH_RATE_LIMIT_PER_MINUTE ??= '100000';
process.env.RATE_LIMIT_PER_MINUTE ??= '100000';
