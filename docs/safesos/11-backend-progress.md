# Person 2: backend implementation status

This branch now contains the first usable backend foundation: three ordered SQL migrations, a PostGIS schema, Better Auth email/password sessions, server-side resident roles, read APIs, public report submission and scoped status tokens, verification tasks, coordinator decisions, notice approval and publication, audit records, and an in-app notification queue. High-impact notices require an authenticated coordinator/admin/authority; test notices cannot be published.

## Local setup

Install Node 24.24.0, pnpm 12.30.1 and Docker Desktop using [the stack guide](10-development-and-railway.md). Copy `.env.example` to `.env.local`, replace each placeholder secret with a separate random secret of at least 32 characters, then run:

```powershell
pnpm install --frozen-lockfile
docker compose up -d db
node --env-file=.env.local scripts/migrate.mjs
pnpm dev
```

To make a trusted local user an admin, sign them up, then run `node --env-file=.env.local scripts/set-role.mjs user@example.test admin`. The command audits the role grant. Never expose the database or admin script to browsers.

## API map

The detailed operation list is in [`backend-api.yaml`](backend-api.yaml). Implemented areas include alerts, dashboard, map GeoJSON, public resource search/listing, approved guidance and grounded guidance lookup; authentication and `/me`; user preferences and notifications; report submission, scoped status and evidence; verifier task list/response; coordinator report decisions; notice draft, approve, publish and cancel; and admin source-health/audit views.

All protected routes resolve the Better Auth session and then the server-managed role link. User input cannot set roles. Reports are currently anonymous submissions with an HMAC-derived, idempotent access token, a 10-per-hour IP bucket, audit event and initial unverified incident. `x-real-ip` is used for the bucket; confirm Railway supplies this header before public deployment. Do not log or share report access tokens.

Notice publication queues in-app deliveries only for explicit `target_user_ids`. Push and SMS provider delivery belongs to the notification worker integration and is not implemented here. Resource search matches the resources table; it is not a general geocoder. The chat endpoint retrieves approved text guidance and does not call a language model.

## Verification and remaining work

Validated locally on Node 24.24.0 and pnpm 12.30.1: frozen dependency installation, repeatable PostgreSQL/PostGIS migrations, TypeScript check, production webpack build, email/password sign-up and sign-in, resident report creation/readback, denial of resident admin access, and trusted admin role grant. Docker Desktop 4.103.0 runs the local PostGIS image.

Before real-user use, still add provider-backed push/SMS delivery and retries, trusted proxy configuration/rate-limit cleanup, email verification/password reset delivery, broader authorization and abuse checks, RLS policies, retention/deletion jobs, geocoding/boundary data, and a privacy/security review. The source integrations and Railway deployment need their own credentials and configuration. Do not use real incident records until those controls are reviewed.

The numbered SQL migration runner applies each file once under an advisory lock. Add future migrations as the next `NNNN_name.sql` file and keep the lockfile committed.

## Person 2 completion addendum

The backend workstream includes a role-protected coordinator report queue at `GET /api/v1/admin/reports`, privileged report status access, an OpenAPI entry for each implemented route family (including auth and Railway health), and deterministic fictional demo records. Set `$env:DEMO_MODE="true"` in PowerShell before running `pnpm seed:demo`, and only against a local or isolated demo database. The seeded alerts are `test` status and are hidden from public alert, dashboard, and map responses unless the web service also has `DEMO_MODE=true`. Seed titles and resources say DEMO; their `example.test` source is intentionally nonfunctional.

The workstream is complete for this backend branch's defined implementation scope. It does not include provider-backed push/SMS, live source ingestion, deployment/production credentials, full security/privacy sign-off, RLS, retention jobs, or browser/worker integration owned by the other workstreams. Run these checks again after shared-branch merges.
