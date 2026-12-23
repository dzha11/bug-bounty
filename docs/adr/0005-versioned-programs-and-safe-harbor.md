# 0005. Immutable program versions and hash-bound Safe Harbor acceptance

- Status: Accepted
- Date: 2026-12-23

## Context
FR-05 requires a public catalog of bug bounty programs with typed scope, rules, dates and a
reward matrix, where **every change creates a new version** (AC4). FR-06 requires a researcher
to accept the Safe Harbor terms before the first report, storing the program, the rules version,
the SHA-256 of the text, the time and the researcher (AC1), and a report can't be submitted
without a valid acceptance **for the current version** (AC2). FR-14 AC2 requires reward changes
to apply only to reports submitted after the change. The content must be available in Kazakh,
Russian and English.

The terms are a legal authorization to test state systems. If they change after a researcher
accepted them, it must be provable which exact text the researcher agreed to and which reward
range applied to their report. Background and sources: `docs/research/t16-programs-safe-harbor.md`
(HackerOne, Intigriti, Bugcrowd, disclose.io, CISA VDP template, Kazakhstan's white-hat practice).

## Decision
- **Program and versions.** `programs` holds identity and state (slug, owning organization,
  visibility, status, current version). Everything researchers read lives in
  `program_versions`: title, summary, rules and Safe Harbor text, allowed and forbidden methods,
  start and end dates, plus its **assets** (type, identifier, in or out of scope, tier, maximum
  severity) and its **reward matrix** (tier × Low / Medium / High / Critical / Exceptional,
  min and max in tiyn).
- **Draft, then publish.** An operator edits one draft. Publishing freezes it as version N + 1
  and makes it current. Published versions are never updated (no code path, plus a database
  trigger, as in ADR 0004). The version list is the public change history.
- **Content hash.** Each published version stores `content_sha256` = SHA-256 of the canonical
  JSON of the whole version: texts in all languages, methods, dates, assets and rewards.
- **Safe Harbor acceptance** stores researcher, program, version and `content_sha256`. The
  client sends the hash it displayed, and the server accepts only if it equals the current
  version's hash, so nobody can accept a text they were not shown. A new version needs a new
  acceptance.
- **Reports pin a version.** A report stores the `program_version_id` it was submitted under.
  Its scope check and reward range come from that version (FR-14 AC2).
- **Languages.** Texts are `{ en, ru?, kk? }` with English required and used as fallback.
  The hash covers all languages, so a translation change is a new version.
- **Accepting reports** is a pure function: status `active` and `starts_at ≤ now < ends_at`.
- **Private programs** answer 404, not 403, to users who are not invited (FR-34).
- Creation, publishing, status changes and acceptances are written to the audit log in the
  same transaction.

## Alternatives considered
- **Edit the program in place and keep a history table:** simpler writes, but the current row and
  the history can drift, and reports would point to a row that changes under them.
- **Store only a version number in the acceptance:** proves *which* version, but not *what* it
  said if the row is ever altered. The hash makes the acceptance self-verifying.
- **Hash only the Safe Harbor text:** a change of scope or rewards would not require a new
  acceptance, although scope is exactly what the authorization covers.
- **A separate table per language:** normalised, but every read becomes a join and a version could
  be published with half its rows missing. Three languages fit a `jsonb` value well.
- **Free-text scope (one "in scope" and one "out of scope" text):** easy to write, but scope can't be
  checked automatically (FR-07 AC3) and assets can't carry a criticality for scoring (FR-13).

## Consequences
- Report intake (T19) and scoring (T13 / T24) read scope, tiers and rewards from the pinned version.
- Fixing a typo creates a new version and asks researchers to accept again. This is the correct
  legal behaviour, and the UI should explain it ("the terms changed on …, see the changes").
- Old versions are kept forever. At the scale of a national program (tens of programs, a few
  versions a month) the storage is negligible.
- The operator can publish with English only. Missing Kazakh or Russian texts are shown with an
  English fallback and a notice. Making them required later is a change to the validation schema.
