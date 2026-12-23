# 0004. Hash-chained, append-only audit log in PostgreSQL

- Status: Accepted
- Date: 2026-12-23

## Context
FR-29 requires that every user action is logged: logins, views and downloads of a PoC, every
status change and every decision. NFR-03 requires the log to be append-only and tamper-evident:
each record stores the SHA-256 hash of the previous one, UPDATE and DELETE are blocked in the
database, the application's database user has no UPDATE or DELETE rights, and an endpoint
verifies the chain. The log is the evidence when a researcher, an agency and the operator
disagree about what happened, so an insider with database access must not be able to rewrite it
unnoticed. References: OWASP ASVS 4.0.3 V7 (logging), NIST SP 800-92, ISO/IEC 27001 A.8.15.

## Decision
One table, `audit_log`, in the same PostgreSQL database, written by `src/audit/AuditLog`.

- **Hash chain.** `hash = SHA-256(canonical JSON of seq, time, actor, action, subject, ip,
  details, prev_hash)`. The first record links to 64 zeros. Keys are sorted (canonical JSON),
  because `jsonb` doesn't keep key order. The hashing is a pure function
  (`audit/domain/audit-chain.ts`) with unit tests for every kind of tampering.
- **Gapless sequence.** `seq` is 1, 2, 3, … assigned by the application, not a database
  sequence (sequences leave gaps after a rollback). Appends take a transaction-level advisory
  lock, so parallel requests can't link to the same previous record.
- **Three layers against changes.** (1) The API has no update or delete code path. (2) A trigger
  rejects UPDATE, DELETE and TRUNCATE for every user, including the owner. (3) The API's
  database user `cyberhunt_app` has no UPDATE, DELETE or TRUNCATE right on the table (checked
  in CI). Whoever can still bypass this (the owner or a superuser disabling the trigger) leaves a
  broken chain.
- **Verification.** `GET /api/audit/verify` recomputes every hash in batches of 1000 and returns
  the first broken record and the reason (`hash_mismatch`, `prev_hash_mismatch`,
  `sequence_gap`). `GET /api/audit` lists events newest first with a cursor. Both need the
  `audit:read` / `audit:verify` permissions (administrator).
- **Same transaction.** `append(event, tx)` accepts a transaction, so later a report status
  change, a payment decision and their audit records commit together or not at all.
- **Fail closed.** The write is awaited. If the audit log can't be written, the request fails.

## Alternatives considered
- **Log files / stdout only** (the previous `SecurityEvents`): simple, but anyone with server
  access can edit them, nothing proves completeness, and they can't be queried per report.
- **Blockchain / distributed ledger:** the same tamper evidence as a hash chain, plus a
  network, consensus and operating cost a single operator doesn't need.
- **PostgreSQL extension (pgaudit) or a separate log service:** records SQL statements rather
  than business events ("researcher X downloaded PoC of report Y"), and is harder to verify
  from the application.
- **Signing each record (HMAC or a private key):** stronger against someone who rewrites the
  whole chain, but needs key management. Possible later; see Consequences.

## Consequences
- Every later module (reports, payments, appeals, remediation) records its events through
  `AuditLog.append`, in its own transaction.
- Appends are serialised. At diploma scale (tens of events per second) this is not a limit.
- Someone with owner rights could rebuild the whole chain from a changed record onwards.
  Against that, publish or store the `lastHash` from `/api/audit/verify` outside the database
  regularly (e.g. in the daily backup log or a signed report, T42), and later sign records
  with a key the database administrator doesn't have.
- The revoke in the migration names the role `cyberhunt_app`. A deployment with another
  `APP_DB_USER` must revoke those rights itself (the trigger still blocks changes).
- Personal data in `details` can't be deleted later (GDPR-style erasure). Only ids, actions and
  technical context go into the log, never report contents or passwords.
