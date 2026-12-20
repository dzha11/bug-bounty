import pg from 'pg';
import './setup-env.js';
import { runMigrations } from '../src/database/migrate.js';

/** Recreates the test database schema from the migrations once per e2e run. */
export default async function setup(): Promise<void> {
  const url = process.env.DATABASE_URL!;
  const dbName = new URL(url).pathname.slice(1);
  if (!dbName.endsWith('_test')) {
    throw new Error(
      `Refusing to reset "${dbName}": e2e tests only run against a database whose name ends in _test`,
    );
  }
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    await client.query(
      'drop schema if exists public cascade; drop schema if exists drizzle cascade; create schema public;',
    );
  } finally {
    await client.end();
  }
  await runMigrations(url);
}
