import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/database/schema/index.ts',
  out: './drizzle',
  casing: 'snake_case',
  dbCredentials: {
    url:
      process.env.DATABASE_URL ??
      'postgresql://cyberhunt:cyberhunt-pass@localhost:5433/cyberhunt',
  },
  strict: true,
  verbose: true,
});
