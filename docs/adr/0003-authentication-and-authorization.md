# 0003. Authentication with mandatory TOTP and permission-based access control

- Status: Accepted
- Date: 2026-12-20

## Context
FR-01..FR-03, NFR-01, NFR-02, NFR-05 and NFR-13 require registration with a verified e-mail,
password + TOTP login, lockout, six roles enforced on every endpoint, and protection against
IDOR. The platform handles unpatched vulnerabilities of state systems, so a stolen session or a
wrongly opened endpoint is a serious incident. References: OWASP ASVS 4.0.3 (V2, V3, V4),
NIST SP 800-63B, RFC 6238, OAuth 2.0 Security BCP (refresh token rotation).

## Decision
**Passwords.** Argon2id (m = 19 MiB, t = 2, p = 1). At least 12 characters, no composition
rules, checked against a breach list (offline list, optional Have I Been Pwned range API).
Unknown e-mails cost the same time as wrong passwords.

**Two-step login, 2FA mandatory.** Step 1 checks the password and returns a 5-minute `mfa`
token. Step 2 needs a TOTP code (or a one-time recovery code). On the first login the user sets
up TOTP (QR code) and gets 10 recovery codes. TOTP secrets are encrypted with AES-256-GCM, and
each accepted time step is stored so a code works only once. Wrong passwords and wrong codes
both count: 5 failures lock the account for 15 minutes.

**Sessions.** A 15-minute JWT access token (HS256, `typ` claim, issuer and audience checked),
kept in memory by the web app and sent as a bearer token. A random refresh token in an
HttpOnly, SameSite=Strict cookie limited to `/api/auth`, stored only as a SHA-256 hash and
rotated on every use. Reuse of an old refresh token revokes the whole session family.

**Authorization.** Endpoints require **permissions**, not roles. One matrix in
`identity/domain/permissions.ts` maps each role to its permissions. A global guard denies by
default: an endpoint without `@Public()` or `@RequirePermissions()` is refused for everyone.
The user and roles are loaded from the database on every request, so blocking a user or
removing a role takes effect immediately. Permissions with the `:own` / `:agency` scope still
need an ownership check in the service (IDOR).

**Separation of duties.** Some roles can never be combined (agency + payment committee, agency +
appeal committee, operator + appeal committee, researcher + any staff role). The administrator
manages accounts but has no triage, payment or appeal permissions. Nobody can change their own
roles. Staff accounts are created by invitation, so the administrator never knows their password.

## Alternatives considered
- Session cookies with server-side sessions only: simpler revocation, but CSRF protection is
  needed on every endpoint, and the API is also meant for non-browser clients.
- Long-lived JWTs without refresh tokens: no way to revoke a stolen token.
- Role checks in controllers (`@Roles('operator')`): spreads the policy over many files and makes
  the role x endpoint matrix hard to review. Permissions keep it in one table.
- Optional 2FA: weaker, and FR-02 requires TOTP for every login.
- An external identity provider (Keycloak): strong, but a large extra service for a diploma MVP;
  the same design could move there later.

## Consequences
- One database read per request for the user and roles (indexed primary key lookup).
- The e2e test `access-matrix.e2e-spec.ts` lists every endpoint with its allowed roles. A new
  endpoint must be added there, otherwise CI fails (NFR-01 AC1).
- E-mail goes through a `Mailer` port: console, SMTP (Mailpit in development) or in-memory in
  tests, chosen by `MAIL_TRANSPORT`.
- Security events are logged as JSON lines for now. T18 replaces `SecurityEvents` with the
  hash-chained audit log without changing callers.
- Not done yet: password reset, operator blocking of researchers with reasons in the UI (T38),
  Researcher ID and NDA acceptance (T34), the auth UI (T15).
