# CyberHunt KZ

State bug bounty platform of Kazakhstan. Diploma project of Yessen Zhumagali (SE-2419).

## Goal

Create one platform where registered security researchers **legally** test approved government
digital systems, **confidentially** report the vulnerabilities they find, receive an **objective**
assessment and a **guaranteed** reward.

> Found it legally → reported it safely → got an independent assessment quickly →
> got paid for sure → the state fixed it → the operator retested it.

## Users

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

## Research contribution

Most bug bounty platforms price a finding by its CVSS score alone. This project proposes a
**multi-factor model** (CVSS + real impact + exploitability + scale of exposure + asset criticality,
adjusted by report quality) and compares it with the CVSS-only baseline.

## Repository structure

```
backend/    NestJS + TypeScript API (http://localhost:3001/api)
frontend/   Next.js + React + Tailwind CSS web app (http://localhost:3000)
```

## Run locally

Prerequisites: Node.js 22+.

```bash
cd backend && npm install && npm run start:dev    # API
cd frontend && npm install && npm run dev         # web app
```

Check the API: `GET http://localhost:3001/api/health`

## Status

Clean project skeleton. Features are added module by module (design first, then code).
This is a research prototype: no real government system is authorised for testing by this repository.
