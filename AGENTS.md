# Working rules for AI coding agents (Claude Code, Antigravity, any other)

These rules apply to **every session** in this repository. Follow them exactly.

## 1. Start of every session
1. Read `SPECS.md` **fully**. It is the source of truth for architecture, tasks, owners and interfaces.
2. Read the last 5 entries of `WORKLOG.md` to see what has been done.
3. Ask: **"Who am I working with today, Divya or Lakshmi, and which task ID (T01–T50)?"** Do not start until you know.
4. Check the task's dependencies in SPECS §9. If any are not done (per WORKLOG), say so and ask how to proceed.
5. Restate the task, the files/folders you plan to touch, and your step-by-step plan. **Wait for approval.**

## 2. Ownership
- **Divya (Person 1):** `backend/`, `frontend/client-sdk/`, `docker-compose.yml`
- **Lakshmi (Person 2):** `frontend/bank-web/`, `frontend/admin-dashboard/`, `attack-sim/`, `eval/`
- **Both:** `contracts/`, root config files, `SPECS.md`
- Never edit the other person's folders or `contracts/` without explicit approval. If needed, explain why and ask.

## 3. While working
- **Ask questions whenever anything is unclear.** Do not guess requirements, names, ports or shapes.
- **Suggest better options.** If there is a simpler, faster or more secure way to do the task within the 6-week timeline, say so *before* implementing: what it is, why it is better, the trade-off. Then wait for a decision.
- Do not change folder structure, add major dependencies, or deviate from `SPECS.md` without approval. If a change is approved, update `SPECS.md` (Changelog) and, for interfaces, `contracts/CHANGELOG.md`.
- TypeScript strict mode. Small, readable functions. Comments explain *why*, not *what*.
- Never put secrets, `.env`, or `*.mmdb` files in code or git.
- Keep changes scoped to the current task.
- Keep the file structure simple: create a folder or config file only when it is needed, with no placeholders.

## 4. Testing (required before any commit)
After implementing a feature:
1. Write or update tests for the new behaviour (Vitest unit / Supertest API / Playwright E2E as appropriate).
2. Run **all** checks and show the output:
   - `npm run lint`
   - `npm run typecheck`
   - `npm test`
   - any task-specific check (e.g. curl request, browser test, script run)
3. Manually verify the task's "Done when" condition from SPECS §9 and report exact steps and results.
4. If anything fails, fix it and re-run everything. **Do not proceed to commit with failures.**

## 5. Committing – never without permission
1. Show: summary of changes, list of files changed, test results.
2. Propose a branch and commit message:
   - Branch: a readable name for the work, without task IDs or people's names, e.g. `login-and-logout` or `bank-pages`
   - Message: `T05: login, logout and ES256 JWT issue/verify (Divya)`
3. Ask: **"May I commit this?"** Only commit after an explicit yes.
4. **Never push, merge, rebase, force-push or delete branches without explicit permission.**

## 6. Work log – after every approved commit
Get the current date and time in IST:
- PowerShell: `Get-Date -Format "yyyy-MM-dd HH:mm"`
- bash: `date "+%Y-%m-%d %H:%M"` (laptop clock must be set to IST; do not add `TZ=Asia/Kolkata`, which gives UTC in Git Bash on Windows)

Append an entry to the **top** of the entries in `WORKLOG.md` using the template there, including the commit hash (`git rev-parse --short HEAD`). Then commit the log update as `log: T05 worklog entry (Divya)` (this follow-up commit is pre-approved).

## 7. End of session
Summarise: what was done, what is left on the task, any open questions, and remind the person to update the task status in the shared tracker spreadsheet.
