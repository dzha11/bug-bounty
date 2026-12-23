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
`COOKIE_SECURE`, `SWAGGER_ENABLED`, `AUTH_RATE_LIMIT_PER_MINUTE`, `RATE_LIMIT_PER_MINUTE`, token lifetimes,
`TRUST_PROXY_HOPS` (number of reverse proxies in front of the API, default 0),
`MIGRATION_DATABASE_URL` (owner connection for `migrate.js`, defaults to `DATABASE_URL`).

With `NODE_ENV=production` the API refuses to start with the example `JWT_SECRET` or
`DATA_ENCRYPTION_KEY` from `.env.example`. The local Docker stack sets `ALLOW_EXAMPLE_SECRETS=true`
to allow them; never set it on a real server.

### E-mail

`src/identity/mail` sends the confirmation and invitation e-mails (HTML with a button, plus a
plain-text part). `MAIL_TRANSPORT` picks how:

| Value | What happens |
|---|---|
| `console` (default) | the e-mail is written to the log. Unit and e2e tests use an in-memory mailer |
| `smtp` | sent through `SMTP_HOST`:`SMTP_PORT` (`SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`), from `MAIL_FROM` |

Docker Compose sends everything to **Mailpit**, a local inbox at http://localhost:8025, so no
real address or mail account is needed. To reach real inboxes, set the `SMTP_*` values in `.env`
(see the Gmail example in `.env.example`). A sender on your own domain, such as
`noreply@cyberhunt.kz`, also needs SPF and DKIM records for that domain, or mail lands in spam.
A failed send is logged and doesn't fail the request: the user can ask for a new link.

## Audit log

`src/audit` writes the hash-chained, append-only audit log (FR-29, NFR-03, ADR 0004). Record an
event with `AuditLog.append({ action, actorId, subjectType, subjectId, ip, details })`, and pass
the transaction as the second argument when the event belongs to a database change.

- `GET /api/audit`: events newest first, filters `action`, `actorId`, `subjectId`, cursor `before`
- `GET /api/audit/verify`: recomputes the SHA-256 chain and names the first broken record

The database rejects UPDATE, DELETE and TRUNCATE on `audit_log` (trigger), and the API's
database user has no such rights.

## Database

Drizzle ORM, schema in `src/database/schema/`, SQL migrations in `drizzle/`.

```bash
npm run db:generate -- --name <change>   # after changing the schema: writes a new migration
npm run db:migrate                         # applies migrations to DATABASE_URL
```

The Docker container applies pending migrations on start.

**Two database users (least privilege).** Migrations run as the owner (`POSTGRES_USER`,
`MIGRATION_DATABASE_URL`). The API connects as `cyberhunt_app` (`APP_DB_USER`), which can read
and write rows but can't create, change or drop tables (`docker/20-app-user.sh`). Later
migrations can take rights away for single tables, e.g. `UPDATE` and `DELETE` on the audit log.
The script runs only when the database volume is first created: after pulling this change, run
`docker compose down -v` once.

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
