# 0001. Modular monolith instead of microservices

- Status: Accepted
- Date: 2026-12-16

## Context
CyberHunt KZ has one small team and one database. The report workflow (state change, audit record,
payment decision) must succeed or fail together.

## Decision
One NestJS application split into modules by business area: identity, programs, reports, triage,
scoring, payments, remediation, appeals, audit, analytics. Modules talk through their public
services and domain events, never through each other's database tables.

## Alternatives considered
- Microservices: independent deployment and scaling, but distributed transactions, network
  failures and much more infrastructure. No benefit at this scale.
- Unstructured monolith: fastest start, but business rules get mixed and become hard to test.

## Consequences
- Simple deployment (one backend container) and real database transactions.
- Module boundaries must be kept by discipline and code review.
- A module can be extracted into a service later if needed.
