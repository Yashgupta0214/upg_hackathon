# Person 2: backend progress

This is the first implementation slice. The checked-in SQL creates the proposed core schema and PostGIS indexes. A transaction and advisory lock ensure the initial migration is applied once. The public alerts endpoints only return active or updated alerts whose effective and expiry times permit display; raw source payloads are never returned.

## Start locally

Install Node 24.24.0, pnpm 12.30.1 and Docker Desktop using the development guide. Copy `.env.example` to `.env.local`. Run `pnpm install` to generate the initial lockfile, `docker compose up -d db`, then run `node --env-file=.env.local scripts/migrate.mjs` and `pnpm dev`. Commit the generated lockfile before the team switches to `pnpm install --frozen-lockfile`. PostgreSQL is exposed only on localhost. `/health` checks the web process, not the database.

The initial dependency install and database migration have not yet been verified: registry access timed out and Docker's Linux engine was not running in the development environment. Do not treat this slice as production-ready.

## Available contracts

- `GET /api/v1/alerts?hazard=heatwave&limit=20&offset=0` returns `{ data, pagination: { limit, offset } }`. Filters are optional; maximum limit is 100.
- `GET /api/v1/alerts/{uuid}` returns `{ data }` or a stable error object. Only publicly visible alerts are returned.
- Errors have `{ error: { code, message, request_id } }`. The API currently supports only these query parameters; bbox and status filtering remain to be implemented.
- Database migrations live in `packages/database/migrations`; the shared query schema is in `packages/contracts/alerts.ts`.

## Next work

Add Better Auth and role enforcement, reporter-scoped access, report submission with idempotency and rate limiting, validated state transitions, transactional audit records and a guarded notification outbox. Add spatial filtering, fixtures, OpenAPI and seed data. Before use with real users, implement and verify row-level security, access controls, retention and the remaining safety requirements. This migration is intended for a fresh database; migrations after 0001 require extending the migration runner.
