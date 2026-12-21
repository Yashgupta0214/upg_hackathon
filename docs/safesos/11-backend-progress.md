# Person 2: backend progress

This is the first implementation slice. The checked-in SQL creates the proposed core schema and PostGIS indexes. A transaction and advisory lock ensure the initial migration is applied once. The public alerts endpoints only return active or updated alerts whose effective and expiry times permit display; raw source payloads are never returned.

## Start locally

Install Node 24.24.0, pnpm 12.30.1 and Docker Desktop using the development guide. Copy `.env.example` to `.env.local` and replace `BETTER_AUTH_SECRET` with a unique, high-entropy secret of at least 32 characters. Run `pnpm install --frozen-lockfile`, `docker compose up -d db`, then run `node --env-file=.env.local scripts/migrate.mjs` and `pnpm dev`. PostgreSQL is exposed only on localhost. `/health` checks the web process, not the database. The lockfile was generated with pnpm 11 and still needs confirmation with the pinned pnpm 12.

The full dependency install and database migration have not yet been verified: large registry downloads fail with error 23, and the PostGIS image download is incomplete. Docker Desktop's engine was successfully started. Do not treat this slice as production-ready.

## Available contracts

- `GET /api/v1/alerts?hazard=heatwave&limit=20&offset=0` returns `{ data, pagination: { limit, offset } }`. Filters are optional; maximum limit is 100.
- `GET /api/v1/alerts/{uuid}` returns `{ data }` or a stable error object. Only publicly visible alerts are returned.
- `GET /api/v1/resources?type=&limit=&offset=` returns active resources; `GET /api/v1/guidance?hazard=&phase=&lang=&limit=&offset=` returns approved guidance. Both are unverified work in progress; geographic bounding boxes are not yet supported.
- Better Auth is mounted at `/api/auth/*` with email/password. `GET /api/v1/admin/source-health` requires a session explicitly linked through `auth_user_links` to an active admin or authority. These changes have not yet been integration-tested and should not be exposed to real users. A trusted administrator must create role links; signups cannot choose a role.
- Errors have `{ error: { code, message, request_id } }`. The API currently supports only these query parameters; bbox and status filtering remain to be implemented.
- Database migrations live in `packages/database/migrations`; the shared query schema is in `packages/contracts/alerts.ts`.

## Next work

Verify Better Auth and role enforcement, then add reporter-scoped access, report submission with idempotency and rate limiting, validated state transitions, transactional audit records and a guarded notification outbox. Add spatial filtering, fixtures, OpenAPI and seed data. Before use with real users, implement and verify row-level security, access controls, retention and the remaining safety requirements. The migration runner applies numbered SQL files in order.
