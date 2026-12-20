# 0002. Drizzle ORM and SQL migrations for PostgreSQL

- Status: Accepted
- Date: 2026-12-20

## Context
The backend needs a typed way to query PostgreSQL 16 and versioned schema migrations (T12).
The workflow relies on transactions, conditional updates (lockout counters, single-use tokens,
TOTP replay protection), row locks and, later, database triggers and grants for the audit log.
The backend is an ES module project (`"type": "module"`) on NestJS 12.

## Decision
Use **Drizzle ORM** with the `node-postgres` driver. The schema is written in TypeScript
(`backend/src/database/schema`), `drizzle-kit generate` produces plain SQL migration files in
`backend/drizzle/`, and they are reviewed in pull requests like code. The API container applies
pending migrations on start (`node dist/database/migrate.js`).

## Alternatives considered
- Prisma: very good tooling, but its own schema language and generated client, a heavier
  runtime, and atomic SQL such as `update ... where ... returning` with expressions needs raw SQL.
- TypeORM: decorators fit NestJS, but weaker type safety, and its migrations generated from
  entities are often wrong for constraints and partial indexes.
- Raw SQL with `pg`: full control, but no type checking of queries.

## Consequences
- Queries are type-checked against the schema, and the SQL that runs is easy to predict.
- Migrations are SQL, so triggers, grants and check constraints (needed for NFR-03) are simple to add.
- Drizzle is younger than Prisma or TypeORM: pin versions and read release notes before upgrading.
