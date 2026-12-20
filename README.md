# CyberHunt KZ

[![CI](https://github.com/dzha11/bug-bounty/actions/workflows/ci.yml/badge.svg)](https://github.com/dzha11/bug-bounty/actions/workflows/ci.yml)

**State bug bounty platform of Kazakhstan.** Diploma project, Software Engineering.

> Found it legally → reported it safely → got an independent assessment quickly →
> got paid for sure → the state fixed it → the operator retested it.

## Team

| Name | Group | Responsibilities |
|---|---|---|
| Yessen Zhumagali | SE-2419 | Backend, frontend, DevOps, research |

**Supervisor:** Almas Myrzakhmetov

## Problem

Government digital systems have security vulnerabilities. Researchers who find them have no legal,
safe way to report them and no guaranteed reward, so many vulnerabilities stay unreported or are sold.

## Goal

Create one platform where registered security researchers **legally** test approved government
digital systems, **confidentially** report the vulnerabilities they find, receive an **objective**
assessment and a **guaranteed** reward.

## Target users

| Role | What they do |
|---|---|
| Researcher | Tests approved systems, submits reports, earns rewards and rating points |
| Operator | Triage: checks scope, reproducibility and duplicates, assigns severity, retests fixes |
| Government agency | Owns the systems, receives reports, fixes vulnerabilities |
| Payment / appeal committee | Approves payouts and decides appeals independently of the agency |

## Report lifecycle

Submitted → Triage → Validated → Duplicate / Accepted → Severity Assigned → Reward Approved →
Paid → Remediation → Retest → Closed

The reward is paid before remediation, so it never depends on how fast the agency fixes the issue.

## Expected outcomes

- Working MVP of the platform covering the full report lifecycle
- A multi-factor vulnerability reward model, evaluated against the CVSS-only baseline on real CVE data
- Security evaluation of the platform (OWASP ASVS, automated scans, access-control tests)

## Research contribution

Most bug bounty platforms price a finding by its CVSS score alone. This project proposes a
**multi-factor model** (CVSS + real impact + exploitability + scale of exposure + asset criticality,
adjusted by report quality) and compares it with the CVSS-only baseline.

## Scope

In scope: registration with 2FA, program catalog, Safe Harbor, encrypted report submission,
triage with duplicate detection, scoring and reward calculation, payment approval, remediation
and retest, dashboards, audit log.
Mocked: KYC, real money transfers, SIEM. No real government system is authorised for testing by
this repository.

## Technologies

| Part | Technology |
|---|---|
| Backend | NestJS, TypeScript |
| Database | PostgreSQL 16 |
| Frontend | Next.js, React, Tailwind CSS |
| Tests | Vitest, Supertest |
| DevOps | Docker, Docker Compose, GitHub Actions |

## Repository structure

```
backend/     NestJS API (http://localhost:3001/api)
  test/      end-to-end tests
frontend/    Next.js web app (http://localhost:3000)
docs/        report sections, diagrams, ADRs, prototype
docker/      database init scripts
.github/     CI workflow
```

## Run

### With Docker (recommended)

```bash
cp .env.example .env
docker compose up -d --build --wait
docker compose exec backend node dist/scripts/create-admin.js admin@cyberhunt.test "Admin Name"
```

Web app: http://localhost:3000. API: http://localhost:3001/api/health. API docs: http://localhost:3001/api/docs. Stop with `docker compose down`.

### Without Docker

Prerequisites: Node.js 22.

```bash
docker compose up -d db   # PostgreSQL on localhost:5433
cd backend
npm install
npm run db:migrate
npm run start:dev
```

In a second terminal:

```bash
cd frontend
npm install
npm run dev
```

## Test

```bash
cd backend
npm run lint
npm test
npm run test:e2e
```

CI runs all checks on every push and pull request.

## Links

- Project board: https://github.com/users/Yessenchik/projects/8
- Documentation: [docs/](docs/)
- Architecture decisions: [docs/adr/](docs/adr/)

## Status

Project skeleton, Docker and CI are done. Identity and access (T14) is done: registration, e-mail
confirmation, password + TOTP login, lockout, refresh tokens, roles and permissions. Features are added module by module (design first, then code).
