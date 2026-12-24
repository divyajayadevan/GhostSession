# Infrastructure

Docker Compose setup for Redis 7 and PostgreSQL 16.

**Owner:** Divya

Start and stop the databases from the repository root with `npm run db:up` and `npm run db:down`. Stopping keeps the data.

PostgreSQL applies its credentials only when the volume is first created. If you change them in `.env` later, this command resets the databases and **deletes all local data**:

```
docker compose --env-file .env -f infra/docker-compose.yml down -v
```
