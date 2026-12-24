# GhostSession Work Log

Newest entries first. One entry per commit (task work), written right after the commit.
Times are IST (Asia/Kolkata).

## Template

```
### YYYY-MM-DD HH:MM IST · T<ID> · <Divya | Lakshmi>
- **Commit:** <short hash> on branch <branch>
- **What was implemented:** <feature in 1–3 lines>
- **How it was implemented:** <approach, key files, libraries, important decisions>
- **Tests:** <tests added/run and results; manual checks done>
- **Deviations from SPECS / alternatives considered:** <none, or what and why>
- **Open issues / next steps:** <anything left, blockers, questions>
```

---

## Entries

<!-- New entries go directly below this line -->

### 2026-12-25 00:39 IST · Monorepo setup (T02) and Docker Compose (T03) · Divya
- **Commit:** f3f3dde on branch monorepo-and-docker-setup (project documents added just before it in ce31047)
- **What was implemented:** Repository skeleton, shared lint/type/test/format tooling, Redis 7 and PostgreSQL 16 in Docker, and a minimal API with `GET /health`.
- **How it was implemented:** npm workspaces, with separate TypeScript and Vitest config per package so work on one feature rarely affects another. Shared packages export TypeScript source directly and `tsx` runs it, so there is no build step. Node loads `.env` itself, so no `dotenv`. Redis and Postgres take credentials from `.env`, bind to 127.0.0.1 only, and have healthchecks and named volumes.
- **Tests:** 3 Vitest tests pass (engine, ghost-client, Supertest for `/health`); lint and typecheck pass. Manually checked on Divya's laptop: `npm run db:up` gives two healthy containers, both database logins work, and `curl http://localhost:4000/health` returns `{"status":"ok"}`.
- **Deviations from SPECS / alternatives considered:** TypeScript 6.0 instead of 7, because `typescript-eslint` does not support 7 yet. The Docker command in SPECS is now `npm run db:up`. Branch names in AGENTS.md are now readable feature names. Placeholder files were added to `contracts/` and READMEs to Lakshmi's folders; no interfaces were designed.
- **Open issues / next steps:** Lakshmi to confirm the files in the shared folder and Lakshmi's own folders, and to test the setup on Lakshmi's laptop. Protect `main` on GitHub. Then write and freeze the contracts together (T01).
