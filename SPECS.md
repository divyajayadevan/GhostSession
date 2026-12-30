# GhostSession: Project Specification

> **This file is the single source of truth.** Read it fully before changing any file or folder.
> If something here is wrong, unclear or blocks a better approach: **stop, explain, and ask** before deviating.
> Any agreed change to this file is recorded in the Changelog at the bottom and in `WORKLOG.md`.

- **Project:** GhostSession – Zero-Trust Session Protection & Anomaly Detection Middleware
- **Team:** Divya Jayadevan (U2304026) – Person 1 · Lakshmi Siju (U2304041) – Person 2
- **Guide:** Mr. Mathews Abraham, Asst. Professor & Asst. HoD, Dept. of IT, RSET
- **Duration:** 6 weeks (Weeks 1–5 build and evaluate, Week 6 write-up and buffer)

---

## 1. Problem

Web apps trust any request carrying a valid token (JWT). A token stolen through XSS, malware or an insecure network lets an attacker take over the session without the password or 2FA (session hijacking). Stateless JWTs also cannot be revoked before expiry.

## 2. Solution: three defence layers

| Layer | What it does | Response |
| --- | --- | --- |
| **L1 Proof-of-possession (DPoP, RFC 9449)** | Browser creates a **non-extractable** ECDSA P-256 key at login. Access token carries the key thumbprint in `cnf.jkt`. Every request carries a fresh signed DPoP proof. | Missing/invalid proof → revoke session, high-risk alert |
| **L2 Continuous risk scoring** | Each request compared to the session baseline (fingerprint, UA, IP/ASN/country, travel speed, concurrency, client type). Score 0–100. | Allow / step-up / revoke |
| **L3 Token lifecycle hardening** | 10-min access tokens (in JS memory only), refresh token in HttpOnly SameSite=Strict cookie, refresh rotation with reuse detection, Redis session state for instant revocation. | Kill whole token family |

Each layer can be toggled at runtime from the admin dashboard (for demo and evaluation).

## 3. Architecture

```
Victim browser ──► Express server (port 4000) ──► Redis / PostgreSQL / GeoLite2 files
  bank-web           ├─ GhostSession middleware (guards every protected route)
  + ghost-client SDK ├─ Auth service
                     ├─ SecureBank API
Attacker ──────────► └─ Admin API + Socket.IO ◄──► admin-dashboard
```

### Request flow
1. **Login:** ghost-client creates key pair + fingerprint, sends credentials with DPoP proof. Server checks password, creates `sid`, stores baseline in Redis, returns access token bound to key + sets refresh cookie.
2. **Every call:** SDK sends `Authorization: DPoP <access_token>`, `DPoP: <proof JWT>`, `X-Ghost-FP: <base64url JSON fingerprint>`.
3. **Middleware:** verify JWT → load session → verify DPoP (R1) → build context → rules R3–R9 → decide → act → async log → emit `request:scored`.
4. **Revoke:** Redis status `revoked`, alert row in Postgres, `alert:new` to admin room, `session:revoked` to the user's room (victim tab logs out).
5. **Refresh:** rotate refresh token; reuse of an old one revokes the family and session (R2).

## 4. Detection rules

| ID | Rule | Weight |
| --- | --- | --- |
| R1 | DPoP failure: missing proof, bad signature, `htm`/`htu` mismatch, `iat` older than 60 s, proof `jti` reused, thumbprint ≠ `cnf.jkt` | **100 (hard)** |
| R2 | Refresh-token reuse | **100 (hard)** |
| R3 | Browser family or OS differs from baseline | +40 |
| R4 | Scripted client UA (curl, python-requests, Postman, wget, empty) | +30 |
| R5 | Fingerprint drift: timezone +15, screen +10, language +10, platform +10, hardwareConcurrency +5 | up to +50 |
| R6 | Network: same IP 0 · same /24 or ASN +5 · new ASN same country +20 · new country +35 | 0 to +35 |
| R7 | Impossible travel > 900 km/h | +50 |
| R8 | Two different device keys/fingerprints on one session within 60 s | +40 |
| R9 | More than 60 requests/min on one session | +10 |

Score = sum, capped at 100. Every fired rule stores a human-readable reason.

| Score | Decision | Action |
| --- | --- | --- |
| 0–29 | Allow | pass through |
| 30–69 | Step-up | `401 {error:"step_up_required"}`; client shows password modal; success resets baseline; 3 failures or 5 min → revoke |
| 70–100 | Revoke | session revoked, `401 {error:"session_revoked"}`, alert saved + pushed, victim logged out |

Weights, thresholds and layer toggles live in Redis `config:risk` and are editable at runtime.
Target overhead: p95 < 15 ms per request. Target alert/logout latency: < 1 s.

## 5. Data design

**Access token claims:** `sub`, `sid`, `jti`, `iat`, `exp` (10 min), `iss`, `cnf.jkt`. Signed ES256.

**Redis keys**

| Key | Type | Contents | TTL |
| --- | --- | --- | --- |
| `session:{sid}` | Hash | userId, jkt, fpHash, fp (JSON), ip, asn, country, lat, lon, createdAt, lastSeen, riskScore, status (`active`/`stepup`/`revoked`) | 24 h |
| `user:{userId}:sessions` | Set | active sids | – |
| `refresh:{familyId}` | Hash | current token hash, sid, rotation count | 24 h |
| `revoked:jti:{jti}` | String | single revoked access token | remaining life |
| `dpop:seen:{proofJti}` | String | proof replay guard | 120 s |
| `actors:{sid}` | Sorted set | key/fingerprint hashes by timestamp (R8) | 120 s |
| `rate:{sid}` | Counter | requests this minute (R9) | 60 s |
| `config:risk` | Hash | weights, thresholds, toggles | – |

**PostgreSQL tables (Prisma):** `users`, `sessions`, `request_logs` (reasons JSONB), `alerts`, `admin_actions`, `accounts`, `transactions`. Admins are `users` with role `admin`. Money is stored as whole paise (₹100 = 10000).

## 6. Interfaces (draft – finalised and frozen in task T01)

**Ports:** API server 4000 · bank-web 5173 · admin-dashboard 5174 · Redis 6379 · Postgres 5432.

**REST**
- Auth: `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, `POST /auth/step-up`
- Bank: `GET /api/accounts`, `GET /api/transactions`, `POST /api/transfer`
- Admin: `POST /admin/login`, `GET /admin/sessions`, `GET /admin/sessions/:sid`, `GET /admin/sessions/:sid/events`, `POST /admin/sessions/:sid/revoke`, `GET /admin/alerts`, `GET /admin/stats`, `GET /admin/config`, `PUT /admin/config`
- Login: send `{email, password}`, get `200 {accessToken, expiresIn, user: {id, name, email}}`. Admin accounts are refused here; they use `POST /admin/login`. Logout returns `204`.
- Errors: `401 {error: "invalid_token" | "invalid_credentials" | "dpop_invalid" | "step_up_required" | "session_revoked"}`, `400 {error: "invalid_request"}`, `503 {error: "service_unavailable"}` (Redis is down, so the request is blocked), `500 {error: "internal_error"}`

**Socket.IO events** – admin room: `alert:new`, `session:update`, `session:revoked`, `request:scored` · user room: `session:revoked`, `stepup:required`

**ghost-client public API:** `init()`, `login(email, password)`, `api(path, options)`, `stepUp(password)`, `logout()`, `onRevoked(cb)`, `onStepUp(cb)`.
Lakshmi's apps call only these. Divya may change internals freely.

## 7. Tech stack

| Area | Choice |
| --- | --- |
| Runtime / language | Node.js 24 LTS, TypeScript (strict) |
| Monorepo | npm workspaces |
| Backend | Express |
| JWT + DPoP | `jose` |
| Client crypto | Browser WebCrypto (ECDSA P-256, `extractable:false`) + IndexedDB |
| Session store | Redis 7 via `ioredis` |
| Database | PostgreSQL 16 via Prisma 7 (with `@prisma/adapter-pg`) |
| GeoIP / ASN | MaxMind GeoLite2 City + ASN `.mmdb` via `maxmind` |
| UA parsing | `ua-parser-js` |
| Passwords | `bcrypt` |
| Real-time | Socket.IO |
| Frontend | React + Vite, Tailwind CSS, Recharts |
| Mocks | MSW + mock Socket.IO emitter |
| Tests | Vitest, Supertest, Playwright, autocannon |
| Attack scripts | Python 3 + `requests`, curl |
| Infra | Docker Compose (Redis, Postgres) |

Do not add other major dependencies without asking.

## 8. Repository layout and ownership

```
ghostsession/
  SPECS.md  AGENTS.md  CLAUDE.md  WORKLOG.md  README.md
  docker-compose.yml      DIVYA – Redis and Postgres
  backend/                DIVYA – Express server: security engine, auth, bank API, admin API, sockets
  frontend/
    bank-web/             LAKSHMI – victim-facing React app
    admin-dashboard/      LAKSHMI – security admin React app
    client-sdk/           DIVYA – ghost-client browser SDK (fingerprint + DPoP)
  attack-sim/             LAKSHMI – attacker scripts (Python, curl)
  eval/                   LAKSHMI – evaluation harness and results
  contracts/              BOTH – frozen end of Week 1 (openapi.yaml, events.ts, ghost-client.d.ts, CHANGELOG.md)
  data/geoip/             local only, git-ignored (*.mmdb)
```

**Keep it simple:** create a folder only when its work starts, with no placeholder files. Inside `backend/src`, each feature gets its own folder with its tests beside it (e.g. `auth/`, `sessions/`, `risk-rules/`), so work on one feature rarely affects another. npm picks up new folders in `frontend/` automatically.

**Rule:** each person edits only their own folders. Edits to `contracts/` or another person's folder need both to agree, and are noted in `contracts/CHANGELOG.md` and `WORKLOG.md`.

## 9. Work distribution and tasks

Divya (~60%): security engine, SDK, server, infra. Lakshmi (~40%): apps, dashboard, attacks, evaluation, docs.

| ID | Task | Owner | Week | Depends on | Done when |
| --- | --- | --- | --- | --- | --- |
| T01 | Write and freeze contracts (OpenAPI, Socket.IO events, ghost-client interface) | Both | 1 | – | `contracts/` merged, both signed off |
| T02 | Monorepo, TypeScript, ESLint/Prettier, GitHub branch rules | Divya | 1 | – | Both can clone and `npm install` |
| T03 | Docker Compose for Redis + Postgres | Divya | 1 | T02 | `npm run db:up` works on both laptops |
| T04 | Prisma schema + seed data | Divya | 1 | T03 | Migration runs; demo users/accounts seeded |
| T05 | Auth: login (bcrypt), logout, ES256 JWT issue/verify | Divya | 1 | T04 | Login returns a token via curl |
| T06 | Redis session store + revocation check | Divya | 1 | T05 | Revoked session gets 401 |
| T07 | bank-web setup: Vite, React, Tailwind, routing, layout | Lakshmi | 1 | T02 | Empty pages navigable |
| T08 | admin-dashboard setup + admin login screen | Lakshmi | 1 | T02 | Empty pages navigable |
| T09 | MSW mock API + mock Socket.IO emitter from contracts | Lakshmi | 1 | T01 | Frontends run with no backend |
| T10 | ghost-client fingerprint collector | Divya | 2 | T01 | Stable hash across reloads |
| T11 | ghost-client non-extractable key + DPoP proofs | Divya | 2 | T01 | Key survives reload; export fails |
| T12 | ghost-client fetch wrapper: memory token, auto-refresh, hooks | Divya | 2 | T10, T11 | Matches contract |
| T13 | Server DPoP verification, `cnf.jkt` binding (R1), replay cache | Divya | 2 | T11 | curl replay rejected |
| T14 | HttpOnly refresh cookie, rotation, reuse detection (R2) | Divya | 2 | T06 | Old refresh token revokes session |
| T15 | Async request logging to Postgres | Divya | 2 | T04 | Every request in `request_logs` |
| T16 | SecureBank API endpoints | Divya | 2 | T04 | Work behind middleware |
| T17 | SecureBank pages on mocks: login, accounts, transfer, history | Lakshmi | 2 | T09 | Full journey on mocks |
| T18 | Dashboard sessions table + session detail (mock) | Lakshmi | 2 | T09 | Shows device, IP, country, score |
| T19 | Attack scripts A1 (curl replay), A4 (refresh replay) | Lakshmi | 2 | – | Take token as input, report response |
| T20 | Context builder: GeoLite2 + ua-parser-js | Divya | 3 | – | IP → country, ASN, lat/lon |
| T21 | Rules R3–R9 + weighted scoring | Divya | 3 | T20 | Score 0–100 with reasons |
| T22 | Decision engine + session-level revoke | Divya | 3 | T21 | Thresholds trigger right action |
| T23 | Step-up endpoint (password), escalation | Divya | 3 | T22 | Correct password resets baseline |
| T24 | Unit tests for every rule + DPoP edge cases | Divya | 3 | T21 | All pass |
| T25 | Lab-mode trusted IP header (off by default) | Divya | 3 | T20 | Only works when `LAB_MODE=true` |
| T26 | SecureBank step-up modal + "session ended" screen | Lakshmi | 3 | T17 | Both flows work on mocks |
| T27 | Dashboard live alert feed + risk timeline chart (mock) | Lakshmi | 3 | T18 | Mock alerts appear live |
| T28 | Attack scripts A2, A3, A5 | Lakshmi | 3 | T19 | Documented in `attack-sim/README.md` |
| T29 | Attack script A6 (impossible travel) + lab-mode scenarios | Lakshmi | 3 | T25 | Repeatable on one machine |
| T30 | Admin REST API | Divya | 4 | T22 | Matches `openapi.yaml` |
| T31 | Socket.IO server: admin + per-user rooms | Divya | 4 | T22 | Revoke pushes alert + forces logout |
| T32 | Runtime config: weights, thresholds, toggles | Divya | 4 | T22 | Takes effect without restart |
| T33 | Latency benchmark (autocannon) | Divya | 4 | T22 | p50/p95 recorded |
| T34 | Replace mocks with real API + sockets | Lakshmi | 4 | T12, T30, T31 | No mock code in demo build |
| T35 | Dashboard Kill Session + config panel | Lakshmi | 4 | T32, T34 | Kill + toggle L1–L3 works |
| T36 | Playwright E2E: login, transfer, step-up, forced logout | Lakshmi | 4 | T34 | Pass against real backend |
| T37 | Evaluation harness → CSV | Lakshmi | 4 | T28, T29 | One command runs all scenarios |
| T38 | Integration checkpoint: full demo end to end | Both | 4 | T34, T35 | Demo steps 1–6 work on two laptops |
| T39 | Run A1–A6 and L1–L5, log false positives | Both | 5 | T37, T38 | CSV for every scenario |
| T40 | Tune weights/thresholds, fix bugs | Divya | 5 | T39 | No revoke on legitimate scenarios |
| T41 | Security review: storage, CORS, cookie flags, errors | Divya | 5 | T38 | Checklist done |
| T42 | Evaluation 20× per layer config + charts | Lakshmi | 5 | T40 | Charts for detection, FP, latency |
| T43 | Demo rehearsal (two laptops + hotspot) | Both | 5 | T40 | Demo < 6 minutes |
| T44 | Report: engine design + implementation | Divya | 5 | – | Draft shared |
| T45 | Report: UI, attacks, evaluation, results | Lakshmi | 5 | T42 | Draft shared |
| T46 | Report: intro, literature review, conclusion | Both | 6 | – | Reviewed by guide |
| T47 | Presentation slides | Lakshmi | 6 | T42 | Approved by both |
| T48 | Demo video backup | Lakshmi | 6 | T43 | Saved offline |
| T49 | README + setup guide | Divya | 6 | – | Fresh clone runs from README |
| T50 | Final submission | Both | 6 | all | Submitted |

**If Week 4 slips:** cut R9 and the config panel first. Never cut DPoP or the evaluation.

## 10. Prerequisites

### Both Divya and Lakshmi (each on their own laptop)
- [ ] Git (`git --version`), configured with `git config --global user.name` and `user.email`
- [ ] Node.js 24 LTS via nvm-windows (`node -v` → v24.x)
- [ ] Docker Desktop with WSL 2; `docker run hello-world` works; `docker pull redis:7` and `docker pull postgres:16`
- [ ] VS Code / Antigravity with ESLint, Prettier, Prisma, Docker extensions
- [ ] Python 3.12+ and `pip install requests`
- [ ] Chrome **and** Firefox
- [ ] GitHub account with access to the `ghostsession` repo
- [ ] Copy `.env.example` → `.env` (values shared privately, never committed)

### Divya only
- [ ] Create the GitHub repo, add Lakshmi as collaborator, protect `main` (PRs only)
- [ ] Free MaxMind account → license key → download **GeoLite2-City** and **GeoLite2-ASN** `.mmdb` into `data/geoip/` (create it; git-ignored); share privately with Lakshmi; add MaxMind attribution to README

### Lakshmi only
- [ ] Accept the GitHub collaborator invite
- [ ] Clone the repo, copy `.env.example` → `.env`, run `npm install`, `npm run db:up`, confirm both containers are running
- [ ] Put the `.mmdb` files Divya shares into `data/geoip/` (create it)
- [ ] `npx playwright install` (for E2E tests, needed from Week 4)
- [ ] Read: React + Vite guide, MSW quickstart, Socket.IO client docs, Playwright getting started

## 11. Testing and evaluation

**Attack scenarios (must be caught):** A1 curl replay · A2 replay from another browser/machine · A3 replay with spoofed fingerprint · A4 refresh replay · A5 attacker + victim in parallel · A6 impossible travel (lab mode).
**Legitimate scenarios (must not be revoked):** L1 30 min normal use · L2 multiple tabs · L3 Wi-Fi → hotspot · L4 window resize / monitor change · L5 sleep and resume.
**Metrics:** detection rate per scenario and layer config · false-positive rate · alert/logout latency · p50/p95 added latency.

## 12. Definition of done (every task)
1. Matches this spec and the frozen contracts.
2. Tests written for the new behaviour; **all** tests, lint and typecheck pass.
3. Manually verified (state the exact steps and results).
4. Approved by the human, committed, and logged in `WORKLOG.md`.

---

## Changelog
| Date (IST) | Person | Change |
| --- | --- | --- |
| 2026-12-24 | Divya | Initial specification |
| 2026-12-25 | Divya | Docker setup command is now `npm run db:up`, because Compose does not find the root `.env` when run with `-f infra/docker-compose.yml` |
| 2026-12-25 | Divya | Simpler layout (§8): `packages/engine` and `apps/securebank-api` are now `backend/`; `packages/ghost-client` is now `frontend/client-sdk/`; `apps/securebank-web` is now `frontend/bank-web/`; `apps/admin-dashboard` is now `frontend/admin-dashboard/`; `docker-compose.yml` moved to the root; `docs/` removed. Folders are created only when their work starts |
| 2026-12-26 | Divya | Database (§5, §7): admins are `users` with role `admin`; money is stored as whole paise; Prisma pinned to 7.10.1 with `@prisma/adapter-pg`, because Prisma 8 has no matching client and adapter yet |
| 2026-12-30 | Divya | Login and logout (§6): added the login response and the errors `invalid_credentials`, `invalid_request`, `service_unavailable` and `internal_error`; the bank login refuses admin accounts. For Lakshmi to review with the contracts |
