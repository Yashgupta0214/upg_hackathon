# SafeSOS

SafeSOS is a hyperlocal safety web application for everyday risks and emergencies. It brings source-attributed warnings, local reports, practical guidance, and nearby resources together while people retain control of consequential public-safety decisions.

## Run the full-stack app

The integrated Next.js App Router app lives at the repository root. It combines resident, verifier, and coordinator interfaces with the `/api/v1` backend. Use Node 24.24.0 and pnpm 12.30.1 as pinned in `.node-version` and `package.json`.

```powershell
pnpm install --frozen-lockfile
docker compose up -d db
Copy-Item .env.example .env.local
node --env-file=.env.local scripts/migrate.mjs
pnpm dev
```

Live mode uses official source records only. The NDMA SACHET CAP RSS connector is available as `pnpm worker:sachet`; Web Push uses `pnpm worker:push` after VAPID setup and explicit resident opt-in. AQI time series, local water status, SMS, and other provider channels are not connected. Keep `DEMO_MODE=false` and do not seed the live database.

## Offline behavior

The resident dashboard saves the last successful API snapshot separately for Delhi and North Maharashtra for up to 24 hours. Previously retrieved guidance is cached locally by an opaque question key for up to 7 days; when a request fails, only an exact matching question and language can use that saved answer. Cached records are labelled with their save time because alerts or instructions may have changed. Reports can be queued on the device and retried when connectivity returns. Offline caching does not deliver new alerts, push notifications, or SMS; those require a working network and configured delivery providers.

## Project guides

- [`PRODUCT.md`](PRODUCT.md) — confirmed product truth and constraints
- [`DESIGN.md`](DESIGN.md) — SafeSOS visual system
- [Impeccable skill](.agents/skills/impeccable/SKILL.md)
- [Vercel Web Design Guidelines](.agents/skills/web-design-guidelines/SKILL.md)

## Product documentation

- [PRD index](PRD.md)
- [Product overview and scope](docs/safesos/01-product-overview-and-scope.md)
- [Functional requirements](docs/safesos/02-functional-requirements.md)
- [End-to-end workflows](docs/safesos/03-end-to-end-workflows.md)
- [APIs and integrations](docs/safesos/04-apis-and-integrations.md)
- [Database schema](docs/safesos/05-database-schema.md)
- [Architecture and quality requirements](docs/safesos/06-architecture-and-quality.md)
- [Safety, UX and acceptance criteria](docs/safesos/07-safety-ux-and-acceptance.md)
- [Prototype, rollout and references](docs/safesos/08-prototype-rollout-and-references.md)
- [Four-person team plan](docs/safesos/09-team-plan.md)
- [Versioned stack, setup and Railway hosting](docs/safesos/10-development-and-railway.md)
- [Person 2 backend progress and local setup](docs/safesos/11-backend-progress.md)
- [Person 4 fixture ingestion, delivery simulation and release checklist](docs/safesos/12-person-4-integration.md)

