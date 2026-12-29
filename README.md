# GhostSession

Zero-trust middleware that detects and stops hijacked web sessions in real time.

## Prerequisites

- Git
- Node.js 24 LTS (`node -v` shows v24.x). With nvm-windows: `nvm install 24`, then `nvm use 24`
- Docker Desktop with WSL 2, running
- Python 3.12+ and `pip install requests` (attack scripts)
- Chrome and Firefox

An editor with the ESLint, Prettier, Prisma and Docker extensions is recommended.

## Setup

```
git clone https://github.com/divyajayadevan/GhostSession.git
cd GhostSession
cp .env.example .env
npm install
npm run keys:create
npm run db:up
npm run db:migrate
npm run db:seed
npm run dev
```

Change the placeholder passwords in `.env` before running `npm run db:up`. Each password appears twice: on its own and inside the matching URL. If you change the PostgreSQL password after the first start, run `docker compose down -v` first. This **deletes all local database data**.

Then open <http://localhost:4000/health>, which should show `{"status":"ok"}`.

## Demo logins

`npm run db:seed` creates two customers, `asha@securebank.test` and `rahul@securebank.test`, and one admin, `admin@securebank.test`. Their passwords are `SEED_USER_PASSWORD` and `SEED_ADMIN_PASSWORD` in `.env`.

## Commands

| Command               | What it does                                            |
| --------------------- | ------------------------------------------------------- |
| `npm run dev`         | Start the API on port 4000, restarting on changes       |
| `npm run keys:create` | Create your private token signing key (once per laptop) |
| `npm run lint`        | Check code quality                                      |
| `npm run typecheck`   | Check types                                             |
| `npm test`            | Run all tests (needs `npm run db:up` first)             |
| `npm run format`      | Format the code                                         |
| `npm run db:up`       | Start Redis and PostgreSQL, and wait until healthy      |
| `npm run db:down`     | Stop them and keep the data                             |
| `npm run db:migrate`  | Create or update the database tables                    |
| `npm run db:seed`     | Add the demo users, accounts and transfers              |
| `npm run db:reset`    | **Delete all database data** and reload the demo data   |

## Project documents

- [SPECS.md](SPECS.md): design, tasks and folder ownership
- [AGENTS.md](AGENTS.md): working rules for AI coding agents
- [WORKLOG.md](WORKLOG.md): what has been done

## Attribution

This product includes GeoLite2 data created by MaxMind, available from <https://www.maxmind.com>.

The GeoLite2 database files are licensed by MaxMind and are not included in this repository. Create `data/geoip/` and place your own copies there.
