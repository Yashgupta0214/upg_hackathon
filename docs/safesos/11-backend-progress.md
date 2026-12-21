# SafeSOS backend implementation status

The backend includes ordered SQL migrations, a PostGIS schema, Better Auth email/password sessions, server-side resident roles, read APIs, public report submission and scoped status tokens, verification tasks, coordinator decisions, notice approval and publication, audit records, in-app notifications, and an optional Web Push worker. High-impact notices require an authenticated coordinator/admin/authority; test notices cannot be delivered.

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

The detailed operation list is in [`backend-api.yaml`](backend-api.yaml). Implemented areas include alerts, dashboard, map GeoJSON, public resource search/listing, approved guidance and grounded guidance lookup; authentication and `/me`; user preferences and notifications; report submission, scoped status and evidence; verifier task list, accept, submit, coordinator review/cancel; coordinator report decisions; and notice draft, submit, approve, reject, queue, delivery confirmation, and cancel; plus admin source-health/audit views.

All protected routes resolve the Better Auth session and then the server-managed role link. User input cannot set roles. Reports are currently anonymous submissions with an HMAC-derived, idempotent access token, a 10-per-hour IP bucket, audit event and initial unverified incident. `x-real-ip` is used for the bucket; confirm Railway supplies this header before public deployment. Do not log or share report access tokens.

The notice lifecycle is `draft → pending_approval → approved → queued → published`, with rejection/cancellation terminal paths. Queueing delivers in-app notice rows and schedules Web Push for subscribed, opted-in recipients when configured. The private push worker requires VAPID settings; SMS remains unconnected. Resource search matches the resources table; it is not a general geocoder. The grounded chat uses OpenRouter when configured and falls back to approved-text retrieval when unavailable. Person 3's agent package, model adapter, evidence retriever, transactional repository, chat route, coordinator console, and task review UI are merged. The agent can propose verification tasks; it cannot approve or publish notices, and trusted target geometry is still required for agent-created notice drafts.

## Verification and remaining work

The current main branch includes the NDMA SACHET CAP connector and a Web Push worker. Push still requires VAPID keys, successful browser subscription, opted-in preferences, and a continuously running worker. The live CAP feed does not replace local AQI, drought, municipal water, fire dispatch, or traffic feeds. RLS migrations and deployment-specific settings must be applied and reviewed in the target environment.

Remaining production work includes email verification/password-reset delivery, trusted proxy and rate-limit review, broader abuse/privacy review, retention/deletion jobs, hyperlocal geometry and source coverage, and operational monitoring. Do not present a queued push as device receipt; the worker records provider acceptance only.

The numbered SQL migration runner applies each file once under an advisory lock. Add future migrations as the next `NNNN_name.sql` file and keep the lockfile committed.

## Person 2 completion addendum

The backend workstream includes a role-protected coordinator report queue at `GET /api/v1/admin/reports`, privileged report status access, OpenAPI coverage for the implemented route families (including auth and Railway health), and deterministic fictional demo records. Set `$env:DEMO_MODE="true"` in PowerShell before running `pnpm seed:demo`, and only against a local or isolated demo database. The seeded alerts are `test` status and are hidden from public alert, dashboard, and map responses unless the web service also has `DEMO_MODE=true`. Seed titles and resources say DEMO; their `example.test` source is intentionally nonfunctional.

The Person 2 and Person 3 branches are merged on `main`. Migration `0004_agent_workflows.sql` adds the rejected notice state and coordinator task review fields. The API transitions now match the policy package's notice and human task lifecycle; the API requires delivery-worker authentication to mark a queued notice published.

The Person 3 branch is merged into `main`, including its application integrations. Later main commits add live CAP ingestion and Web Push infrastructure. SMS, broad live hazard coverage, deployment configuration, complete security/privacy sign-off, and trusted target-area geometry remain separate project work.
