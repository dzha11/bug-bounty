# T16: Programs, scope, rewards and Safe Harbor: research and implementation plan

Issue T16 (#18) · Requirements FR-05, FR-06, FR-14 (Must), FR-34 (Should) · 2026-12-23

Background research and the implementation plan for the program catalog. The decision itself is
recorded in [ADR 0005](../adr/0005-versioned-programs-and-safe-harbor.md). Parts of this note
feed report sections 3 (literature review) and 7 (design).

---

## 1. What the spec asks for

| ID | Requirement | What it means for the design |
|---|---|---|
| FR-05 | Catalog with object type (website, API, mobile app, other), scope, out of scope, allowed / forbidden methods, start / end dates, reward matrix | A program has typed **assets**, rules, a time window and a reward table |
| FR-05 AC1 | A guest sees public programs, scope and reward range before registering | Public read endpoints, no login |
| FR-05 AC2 | An expired or not-started program can't receive reports | One function `canReceiveReports(program, now)`, used by report submission |
| FR-05 AC3, AC4 | An operator creates and edits programs. **Every change creates a new version** | Immutable program versions, not in-place edits |
| FR-06 AC1 | Safe Harbor acceptance stores program id, rules version, **SHA-256 of the text**, timestamp, researcher | An acceptance table that points to an exact version and its hash |
| FR-06 AC2 | No report without a valid acceptance **for the current version** | A new version needs a new acceptance |
| FR-14 | Reward matrix Low / Medium / High / Critical / Exceptional, min / max, visible without login. **Changes apply only to reports submitted after the change** | A report stores the version it was submitted under |
| FR-34 (S) | Private programs for invited Trusted / Elite researchers, 404 for others | A `visibility` field now. Invitations come in T39 |

Related: FR-07 AC3 ("a target outside the scope is flagged automatically") needs a **scope matcher**
that we can build now and reuse in T18 / T19. FR-13 (scoring) needs **asset criticality**, which
fits naturally as an asset tier.

---

## 2. How existing platforms and standards solve it

### 2.1 Programs and scope

- **HackerOne** models scope as a list of **assets**, each with a type (domain, URL, wildcard,
  IP address, CIDR, mobile app, smart contract and others), a flag "eligible for bounty", a
  **maximum severity**, and an in-scope / out-of-scope status. Out-of-scope is a status on an
  asset, not a separate free-text list. The asset type can't be changed after creation.
  HackerOne also keeps a public history of policy versions as timestamped snapshots.
  [HackerOne: asset details and scoping](https://docs.hackerone.com/en/articles/8593105-asset-details-and-scoping),
  [defining scope](https://docs.hackerone.com/organizations/defining-scope.html),
  [policy versions example](https://hackerone.com/doordash/policy_versions)
- **Intigriti** groups assets into **bounty tiers** (up to five, plus "no bounty") by how
  critical they are. The reward table is **tier × severity**, with severities mapped to CVSS:
  Low 0.1–3.9, Medium 4.0–6.9, High 7.0–8.9, Critical 9.0–9.4, **Exceptional 9.5–10.0**. With
  *ranged bounties* each cell has a min and max, and the payout scales with the CVSS score inside
  the range.
  [Intigriti: bounty tiers](https://kb.intigriti.com/en/articles/5991807-bounty-tiers),
  [ranged bounties](https://www.intigriti.com/blog/product-updates/ranged-bounties-a-flexible-and-granular-bounty-mechanism)
- **Bugcrowd** rates findings P1–P5 with its Vulnerability Rating Taxonomy and gives each
  priority a reward range per **target group**. It recommends higher ranges for hardened,
  sensitive systems (e.g. $500–20,000+) than for untested apps ($150–2,500).
  [Bugcrowd: setting up reward ranges](https://www.bugcrowd.com/blog/setting-up-your-program-reward-ranges/),
  [VRT](https://bugcrowd.com/vrt)

**Takeaway:** typed assets with an in / out status, asset tiers, and a tier × severity matrix of
min / max are the industry pattern. Our spec's five levels (Low … Exceptional) match Intigriti's
exactly, so we can cite it.

### 2.2 Safe Harbor and disclosure policies

- **disclose.io** (open-source, used by Bugcrowd and others) defines maturity levels. **Full
  Safe Harbor (level 4)** needs: explicit authorization to test, a waiver under anti-hacking laws,
  a waiver under anti-circumvention laws, a terms-of-service carve-out for research, and a
  defined scope and process. Level 5 adds a public coordinated-disclosure timeline (typically
  90 days). The organization can only waive claims it controls, not third-party claims.
  [disclose.io Safe Harbor term](https://disclose.io/framework/terms/safe-harbor/),
  [level 4](https://disclose.io/framework/maturity/level-4/),
  [dioterms on GitHub](https://github.com/disclose/dioterms)
- **CISA's VDP template** (US federal agencies, BOD 20-01) is a good model for a **state**
  program. Its sections are Introduction, **Authorization**, Guidelines, **Test methods** (no
  DoS, no physical testing, no social engineering), **Scope**, Reporting, What you can expect,
  Questions, and a **Document change history**.
  [CISA VDP template](https://www.cisa.gov/vulnerability-disclosure-policy-template),
  [BOD 20-01](https://www.cisa.gov/binding-operational-directive-20-01)
- Standards to cite: ISO/IEC 29147 (vulnerability disclosure) and ISO/IEC 30111 (vulnerability
  handling).

**Takeaway:** a Safe Harbor is a versioned legal text with fixed sections. Accepting it means
agreeing to **one exact version**. A change history is part of the policy itself.

### 2.3 Kazakhstan

- Amendments in force since **December 2023** legalized the white-hat institute and the
  BugBounty programme for state and private systems. Researchers may test only the perimeter the
  owner authorized, must report every vulnerability, must not disclose before a fix, and must not
  use DDoS, aggressive tests or social engineering, or keep personal data. Owners sign a contract
  and fund the rewards. The State Committee for Information Security certifies active researchers.
  [CABAR: how the white-hat institute works in Kazakhstan](https://cabar.asia/en/how-white-hat-institute-works-in-kazakhstan),
  [eGov.kz: white hat hackers help detect eGov vulnerabilities](https://egov.kz/cms/en/news/hackers),
  [inform.kz on the 2023 reform](https://www.inform.kz/ru/reformi-v-kiberbezopasnosti-kazahstan-otkrivaet-dveri-dlya-belih-hakerov-ac02d8)
- **Open item for the report:** cite the amending act and the added articles of the Law
  "On Informatization" from the official text on [adilet.zan.kz](https://adilet.zan.kz),
  not from news articles.

**Takeaway:** the rules in Kazakhstan's own practice (authorized perimeter, no DDoS or social
engineering, no disclosure before a fix, no keeping personal data) should be the default
"forbidden methods" and Safe Harbor conditions in our demo programs.

---

## 3. Design decisions (proposed)

### 3.1 Data model

```
organizations          agencies that own systems (id, name, BIN)               ← needed for FR-19
organization_members   user ↔ organization (agency users)

programs               id, slug, owner organization, visibility (public / private),
                       status (draft / active / paused / closed),
                       current_version_id
program_versions       IMMUTABLE once published: program_id, version_no,
                       title, summary, policy_md (rules + Safe Harbor text),
                       each as a localized text { en, ru?, kk? } (see 3.3),
                       allowed_methods[], forbidden_methods[],
                       starts_at, ends_at,
                       content_sha256 (canonical hash of everything above + assets + rewards),
                       change_note, published_at, published_by
program_assets         per version: type (web, api, android, ios, ip_range, other),
                       identifier (https://portal.egov.test, *.egov.test, 10.0.0.0/24, kz.egov.app),
                       in_scope, tier (1–3, = asset criticality for scoring), max_severity,
                       eligible_for_bounty, instructions (localized)
program_rewards        per version: tier × severity (low … exceptional): min_tiyn, max_tiyn
safe_harbor_acceptances researcher_id, program_id, program_version_id, content_sha256,
                       accepted_at, ip, user_agent;  unique (researcher, version)
```

Why these choices:

1. **Immutable versions (event-sourcing light).** Editing creates a new draft version, and
   publishing makes it current. Old versions are never changed. This gives FR-05 AC4 and
   FR-14 AC2 directly: a report stores `program_version_id`, so its reward range is the one that
   was published when it was submitted. It also gives the public change history CISA recommends.
2. **The hash covers the whole version, not only the text.** The acceptance stores
   `content_sha256`. If scope or rewards change, the hash changes, so a new acceptance is needed
   (FR-06 AC2). Canonical JSON plus SHA-256 is the same technique as the audit log (ADR 0004).
3. **Assets with tiers** follow HackerOne / Intigriti, and the tier feeds the "asset criticality"
   factor of the multi-factor scoring model (T13 / T24). That's a direct link to the research part.
4. **Money in tiyn (integers)**, never floats.
5. **Status vs. dates.** `status` is what the operator decides (paused, closed). `starts_at` and
   `ends_at` are what the calendar decides. `canReceiveReports = status = active AND starts_at ≤ now < ends_at`.
6. **Private programs** return 404 (not 403) to non-invited users, so their existence isn't
   revealed (FR-34 AC1). Invitations come in T39. Here we only add the field and the rule.

### 3.2 Pure domain functions (no database, fully unit-tested)

| Function | Rule |
|---|---|
| `validateRewardMatrix` | min ≤ max in every cell. Ranges don't go down from Low to Exceptional. A higher tier pays at least as much as a lower one |
| `matchScope(target, assets)` | URL / host / wildcard / CIDR matching. An explicit out-of-scope rule wins over a wildcard (`*.egov.test` in, `admin.egov.test` out). Returns the asset or `out_of_scope` |
| `canReceiveReports(program, version, now)` | FR-05 AC2 |
| `versionHash(version)` | canonical JSON → SHA-256 |
| `programTransitions` | draft → active → paused ↔ active → closed, as a table like the report state machine |

Property-based tests (fast-check), which the spec analysis already recommends:
- "the scope matcher never says in-scope for a host outside every in-scope asset"
- "changing any field of a version changes its hash"
- "a valid matrix stays valid if every amount is scaled by the same factor"

### 3.3 Languages

The platform supports Kazakh, Russian and English, with **English as the default system
language** (the same as the frontend, `DEFAULT_LOCALE = "en"`).

- Every human-readable program field (title, summary, rules, Safe Harbor text, asset
  instructions) is stored as a localized text `{ "en": "…", "ru": "…", "kk": "…" }` in a
  `jsonb` column. **English is required**, Russian and Kazakh are optional, so an operator can
  publish first and add translations in a later version.
- The API returns the language asked for with `?lang=kk|ru|en` (or `Accept-Language`) and falls
  back to English when a translation is missing. The response says which language was served,
  so the UI can show "not yet translated".
- Identifiers that are not text (asset URLs, CIDR ranges, amounts, dates) are never translated.
- The version hash covers **all** languages. One acceptance therefore covers the policy in
  every language, and fixing a translation is a new version that needs a new acceptance. That
  is deliberate: in a legal text, a translation change is a text change.
- Reason for English as default and required: one complete reference text for reviewers,
  auditors and the defence committee, and a predictable fallback. For a real deployment in
  Kazakhstan the state language (Kazakh) and Russian would become required by policy, which is
  a one-line change in the validation schema.

### 3.4 API (first version)

| Endpoint | Who | Requirement |
|---|---|---|
| `GET /programs` | anyone | FR-05 AC1. Public, active programs with reward ranges |
| `GET /programs/:slug` | anyone (404 if private) | current version: scope, rules, rewards, Safe Harbor text, `contentSha256` |
| `GET /programs/:slug/versions` | anyone | change history (FR-05 AC4) |
| `POST /programs` | operator | creates a program and its first draft |
| `PUT /programs/:slug/draft` | operator | edits the draft (title, rules, assets, rewards, dates) |
| `POST /programs/:slug/publish` | operator | draft → new immutable current version (audit event) |
| `POST /programs/:slug/pause`, `/resume`, `/close` | operator | status transitions (audit event) |
| `POST /programs/:slug/safe-harbor` | researcher | accepts the current version. The body must carry the `contentSha256` the researcher saw, so they can't accept text they didn't see (FR-06 AC1) |
| `GET /programs/:slug/safe-harbor` | researcher | "do I have a valid acceptance for the current version?" |

Every write goes into the audit log (`program.created`, `program.version_published`,
`program.paused`, `safe_harbor.accepted`) in the same transaction.

---

## 4. Implementation plan: 7 steps, one PR each

Each step is a separate branch and PR, with green CI and its own tests. Each is reviewed and merged
before the next one starts. All use `Refs #18`, and the last one uses `Closes #18`.

| # | PR | Content | Tests |
|---|---|---|---|
| 1 | `docs: research and ADR for programs` | This note in `docs/research/`, ADR 0005 "Immutable program versions and Safe Harbor acceptance" | — |
| 2 | `feat(programs): domain model` | Pure functions from 3.2: reward matrix, scope matcher, status table, version hash. No database | unit + property tests (adds `fast-check`) |
| 3 | `feat(programs): database schema` | Migration for the tables in 3.1, the repository, and a check that published versions can't be updated (trigger, like the audit log) | e2e: migration, immutability |
| 4 | `feat(programs): operator API` | create, edit draft, publish, pause / resume / close, audit events, permission matrix | e2e incl. role × endpoint matrix |
| 5 | `feat(programs): public catalog` | list, detail, version history, guest access, private → 404, not-started / expired flags | e2e FR-05 AC1, AC2, AC4 |
| 6 | `feat(programs): Safe Harbor acceptance` | accept current version with hash check, status endpoint, `assertCanSubmit(researcher, program)` ready for report intake | e2e FR-06 AC1, AC2; new version → new acceptance |
| 7 | `feat(programs): demo data` | Seed script with 2–3 demo programs on `.test` domains (eGov portal, a ministry API, a mobile app), using Kazakhstan's rules as forbidden methods, plus README and Swagger examples | smoke test |

The frontend (catalog page, program page, "Accept Safe Harbor" button) is **T17**, the next
issue after these 7 steps.

## 5. Decisions taken

1. **Organizations:** a small `organizations` table is added in step 3. A program belongs to an
   agency, not to a single user. FR-19 (agency workspace) builds on it.
2. **Languages:** kk / ru / en, English default and required (see 3.3).
3. **Demo reward amounts (tier 1, max per severity):** Low 50,000 ₸, Medium 150,000 ₸,
   High 500,000 ₸, Critical 1,500,000 ₸, Exceptional 3,000,000 ₸. Lower tiers pay less.
   These are demo values for open question 1 in section 6.5 of the requirements, not a
   recommendation for real budgets.
