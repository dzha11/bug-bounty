# CyberHunt KZ — backend

NestJS + TypeScript API. Runs on http://localhost:3001, all routes start with `/api`.

```bash
npm install
npm run start:dev   # dev server with auto-reload
npm test            # unit tests
npm run test:e2e    # end-to-end tests (needs PostgreSQL, see below)
npm run lint
```

Health check: `GET http://localhost:3001/api/health`

API docs (Swagger UI): http://localhost:3001/api/docs, OpenAPI JSON: http://localhost:3001/api/docs-json.
Generated from the controllers and the zod validation schemas. On by default, off when
`NODE_ENV=production` unless `SWAGGER_ENABLED=true`. To call a protected endpoint, sign in
through `/auth/login` and `/auth/login/2fa`, press **Authorize** and paste the `accessToken`.

## Configuration

Settings come from environment variables and are validated at startup (`src/config/env.ts`).
For local development, copy `../.env.example` to `../.env`. Required:

| Variable | Meaning |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string |
| `JWT_SECRET` | at least 32 characters, signs access tokens (`openssl rand -base64 48`) |
| `DATA_ENCRYPTION_KEY` | 32 bytes, base64, encrypts TOTP secrets (`openssl rand -base64 32`) |

Optional: `APP_URL`, `CORS_ORIGIN`, `PASSWORD_BREACH_CHECK` (`local` or `hibp`),
`COOKIE_SECURE`, `SWAGGER_ENABLED`, `AUTH_RATE_LIMIT_PER_MINUTE`, `RATE_LIMIT_PER_MINUTE`, token lifetimes.

## Database

Drizzle ORM, schema in `src/database/schema/`, SQL migrations in `drizzle/`.

```bash
npm run db:generate -- --name <change>   # after changing the schema: writes a new migration
npm run db:migrate                         # applies migrations to DATABASE_URL
```

The Docker container applies pending migrations on start.

E2E tests reset and migrate the database `cyberhunt_test` (the name must end in `_test`).
With `docker compose up -d db` it is created automatically, and the tests use
`postgresql://cyberhunt:cyberhunt-pass@localhost:5433/cyberhunt_test` by default.

## Identity and access (`src/identity`)

- Roles: researcher, operator, agency, payment_committee, appeal_committee, admin
  (`domain/roles.ts`, with separation-of-duties rules).
- Permissions per role: `domain/permissions.ts`. Endpoints use `@RequirePermissions(...)` or
  `@Public()`; anything else is denied by the global `AccessGuard`.
- Design and reasons: [ADR 0003](../docs/adr/0003-authentication-and-authorization.md).

### First administrator

```bash
docker compose exec backend node dist/scripts/create-admin.js admin@cyberhunt.test "Admin Name"
```

It prints a one-time link. The administrator sets a password there, signs in, sets up 2FA and
invites other staff with `POST /api/users`.

### Auth API

| Endpoint | Purpose |
|---|---|
| `POST /api/auth/register` | researcher registration (full name, IIN, phone, e-mail, password) |
| `POST /api/auth/verify-email` | confirm the e-mail with the token from the link |
| `POST /api/auth/resend-verification` | send a new confirmation link |
| `POST /api/auth/accept-invite` | invited staff member sets a password |
| `POST /api/auth/login` | step 1: e-mail + password, returns `mfaToken` and `next` |
| `POST /api/auth/2fa/setup` | first login: QR code and secret for the authenticator app |
| `POST /api/auth/2fa/activate` | first login: confirm with a code, returns session + recovery codes |
| `POST /api/auth/login/2fa` | step 2: TOTP `code` or `recoveryCode`, returns session |
| `POST /api/auth/refresh` | new access token from the refresh cookie (rotates it) |
| `POST /api/auth/logout` | revoke the session |
| `GET /api/auth/me` | current user, roles and permissions |
| `GET/POST /api/users`, `GET /api/users/:id`, `PUT /api/users/:id/roles`, `POST /api/users/:id/block`, `POST /api/users/:id/unblock` | administration (admin) |
