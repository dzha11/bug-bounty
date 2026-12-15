#!/bin/sh
# Seeds demo data on the first start only (when the users table is missing or empty).
# The seed script truncates every table, so it must not run on later restarts.
set -e

if [ "${SEED_ON_START:-true}" = "true" ]; then
  COUNT=$(node --input-type=module -e "
    import pg from 'pg';
    const c = new pg.Client({ connectionString: process.env.DATABASE_URL });
    await c.connect();
    const t = await c.query(\"SELECT to_regclass('public.users') AS t\");
    const n = t.rows[0].t ? (await c.query('SELECT count(*)::int AS n FROM users')).rows[0].n : 0;
    console.log(n);
    await c.end();
  ")
  if [ "$COUNT" = "0" ]; then
    echo "Empty database: seeding demo data..."
    node dist/db/seed.js
  fi
fi

exec "$@"
