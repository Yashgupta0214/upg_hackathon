# SafeSOS Development Stack and Railway Hosting

## Version baseline

Versions checked against official release/support references on **21 December 2026**. Pin exact package patches in `package.json` and `pnpm-lock.yaml`; keep the package manager and Node versions in sync across local development and Railway.

| Layer | Baseline | Notes |
|---|---|---|
| OS | Windows 11 / macOS 14+ | Same Node toolchain and repo scripts on all computers |
| Node.js | **24.24.0 LTS** | Pinned stable LTS with current security fixes and official OpenAI Node SDK support; pin in `.node-version`, `package.json` engines and Railway |
| Package manager | **pnpm 12.30.1** | Pin in `packageManager`; commit `pnpm-lock.yaml` |
| Next.js | **16.5.3 stable** | Next 16 requires Node >=20.9 |
| React / React DOM | **19.3.1 stable** | Keep both at the same version; React 19 is recommended for Next 16 |
| TypeScript | **7.1.2 stable** | Next.js 16.3+ documents TypeScript 7 support; strict mode |
| Tailwind CSS | **4.3.5 stable** | Pin `@tailwindcss/postcss` to 4.3.5 too |
| API | Next.js Route Handlers | Same Node/TypeScript stack for UI and API |
| Authentication | **Better Auth 1.7.31 stable** | PostgreSQL-backed sessions and user auth; keep application roles enforced server-side |
| PostgreSQL | **17** | Supported upstream through Nov 2029 |
| PostGIS | **3.5** | Database image `postgis/postgis:17-3.5`, local and Railway |
| ORM / migrations | Drizzle ORM **0.45.4**; Drizzle Kit **0.31.11** | Stable releases; use checked-in SQL migrations; avoid 1.0 release candidates |
| PostgreSQL driver | `pg` **8.23.1** | PostgreSQL driver used by Drizzle |
| Validation | Zod **4.6.7** | Shared API schemas in the contracts package |
| Maps | Leaflet **1.9.4** | Use Leaflet directly in a client-only React component; GeoJSON and configurable tile source |
| AI | OpenAI Node SDK **7.80.0** | Server-side only; Node 24 runtime; provider/model ID in server env; mock adapter for offline work |
| Worker | Node.js **24.24.0** | Same workspace, contracts and database as web app |
| Offline | Browser Service Worker + IndexedDB | Browser APIs, no extra PWA package required |
| Push/SMS | Web Push standard; SMS provider HTTP adapter | Opt-in/permission required; SMS needs provider setup and cell service |
| Test/lint/format | Vitest **5.1.2**, ESLint **9.39.5**, `eslint-config-next` **16.5.3**, Prettier **3.10.3** | Stable; use the ESLint config matching Next.js |
| Local database | Docker Desktop **4.103.0** + Docker Compose V2 | Repeatable PostGIS container on Windows/macOS |
| Hosting | **Railway** | Web, worker and PostgreSQL/PostGIS in one Railway project |

This baseline favors a supported Node LTS shared by Next.js and the selected OpenAI SDK, with the corresponding exact versions in the lockfile. Next.js 16.3 and later documents TypeScript 7 support. PostgreSQL 17 remains supported and Railway supports Next.js, Node and PostGIS. Refresh patches together when the team initializes the workspace; do not use floating `latest`, canary, alpha, beta or RC tags.

## Cross-platform setup

All four people use the same versions and project commands. Do not reserve a workstream for the Mac user. Commit `.node-version`, `pnpm-lock.yaml`, `.env.example`, `docker-compose.yml` and OS-neutral package scripts. Never commit `.env.local`. Install Node 24.24.0 through `fnm` on Windows and macOS to keep the installation user-scoped, then install the exact pnpm version directly with npm. Install Docker Desktop 4.103.0 on each computer; Windows uses its WSL2 backend. This repository currently contains the documentation; run the frozen-lockfile commands after the application workspace and its first lockfile have been added.

**Windows PowerShell**

```powershell
# Install once; after the install completes, reopen PowerShell.
winget install --id Schniz.fnm --exact
# Run this in each new PowerShell session, or add it to your PowerShell profile.
fnm env --use-on-cd | Out-String | Invoke-Expression
fnm install 24.24.0
fnm use 24.24.0
npm install --global pnpm@12.30.1
git clone https://github.com/Yashgupta0214/upg_hackathon.git
cd upg_hackathon
pnpm install --frozen-lockfile
Copy-Item .env.example .env.local
docker compose up -d db
pnpm dev
```

**macOS zsh**

```bash
brew install fnm
echo 'eval "$(fnm env --use-on-cd --shell zsh)"' >> ~/.zshrc
source ~/.zshrc
fnm install 24.24.0
fnm use 24.24.0
npm install --global pnpm@12.30.1
git clone https://github.com/Yashgupta0214/upg_hackathon.git
cd upg_hackathon
pnpm install --frozen-lockfile
cp .env.example .env.local
docker compose up -d db
pnpm dev
```

Provide these common scripts: `pnpm dev`, `pnpm dev:worker`, `pnpm db:up`, `pnpm db:down`, `pnpm db:migrate`, `pnpm seed:demo`, `pnpm check`, and `pnpm build`.

Every workstream must run against fixtures/mocks without depending on teammates' branches or live credentials. The UI uses mock API responses, the AI uses a deterministic fake-model adapter, the worker uses recorded CAP/weather/AQI fixtures, and notification adapters print to console in demo mode. Use fictional records and label them as test data.

## Repository layout

```text
apps/web/                 Next.js UI, admin console and Route Handlers
apps/worker/              Node ingestion, scheduled tasks and notification outbox
packages/contracts/       Shared Zod schemas and TypeScript API types
packages/database/        Drizzle schema, SQL migrations and seeds
packages/agent/           Agent tools, retrieval and approval-aware workflows
packages/ui/              Shared accessible components
fixtures/                 Labelled CAP, weather, AQI and fictional resource data
docs/safesos/              Product and engineering documentation
```

## Railway setup

Create one Railway project with three services.

| Service | Build/run | Networking |
|---|---|---|
| `safesos-web` | `pnpm build` then `pnpm start` (standalone server); health endpoint `/health` | Generated public Railway domain |
| `safesos-worker` | Same build; start worker entry point | Private, no public domain |
| `safesos-postgres` | `postgis/postgis:17-3.5` with persistent volume | Private service variable `DATABASE_URL` |

Set Next.js `output: "standalone"` and Railway `NODE_VERSION=24.24.0`. Services bind to `0.0.0.0`, read Railway's `PORT` where applicable, handle SIGTERM and use a fast health check. Enable backups before storing pilot data. Use Railway private networking between app and database. Apply migrations once during deployment, never on each web request.

Use separate local, staging and production environments. Staging uses fixtures, `DEMO_MODE=true`, console/test notification adapters and an isolated database. Production requires confirmed source access, privacy review, an alert operator and approved notification setup.

| Variable | Services | Purpose |
|---|---|---|
| `DATABASE_URL` | web, worker | Railway private Postgres connection |
| `PORT`, `NODE_ENV`, `APP_BASE_URL` | web/worker | Runtime configuration |
| `AI_PROVIDER`, `AI_MODEL`, `OPENAI_API_KEY` | server/worker | OpenAI adapter configuration and server-side secret |
| `SACHET_FEED_URL`, `IMD_API_KEY`, `CPCB_SOURCE_URL` | worker | Confirmed source configuration |
| `WEB_PUSH_PUBLIC_KEY`, `WEB_PUSH_PRIVATE_KEY` | web/worker | Browser push subscription/signing |
| `SMS_PROVIDER`, `SMS_API_KEY`, `SMS_SENDER_ID` | worker | Optional SMS adapter |
| `DEMO_MODE` | web/worker | Prevents test records appearing as live emergencies |
| `DELIVERY_WORKER_SECRET` | web/worker | Separate shared secret for delivery-worker publication confirmations |

All secrets belong in Railway Variables or local ignored env files. Use a least-privileged database role. Configure SMS only with credentials, sender setup and recipient opt-in. SafeSOS web push/SMS do not equal Cell Broadcast.

## Four-person independent work plan

| Teammate | Ownership | Can start independently with | Handoff |
|---|---|---|---|
| Person 1 — Resident experience | Dashboard, map/list, alerts, daily briefing, report form, offline cache | Fixture JSON and mock APIs | Consume shared contracts for dashboard, alerts, resources and reports |
| Person 2 — Backend/data model | Database migrations, PostGIS, roles, API endpoints, audit and seeds | Synthetic seed data and SQL schema | Publish payload examples and state transitions |
| Person 3 — AI/admin workflow | Chatbot, agent tools, verification tasks, review/approval UI | Fake model adapter and approved sample guidance | Consume report/task/notice contracts; approved notice enters outbox |
| Person 4 — Source/hosting | CAP/IMD/AQI worker adapters, scheduling, source health, delivery adapters and Railway config | Recorded feed fixtures and console notification adapter | Write normalized records/outbox using shared DB contract |

The macOS user can own any one stream. Pair them with a Windows reviewer for a cross-platform check, then rotate the pair. All developers use the same project scripts and fixtures.

### Branch and integration rules

1. Each person works on `feat/<area>-<name>` from the current integration branch.
2. Keep changes in owned folders. Shared schema/API changes must update contracts and fixtures in the same PR.
3. Use `pnpm install --frozen-lockfile`, `pnpm check` and `pnpm build` before requesting review.
4. Each feature includes fixtures so others can integrate without secrets or live feeds.
5. Merge with PRs and keep `main` deployable. Do not commit secrets or real user data.

## Compatibility references

- Node LTS schedule: https://nodejs.org/en/about/previous-releases
- Railway Node version selection: https://railpack.com/languages/node/
- Next.js LTS policy: https://nextjs.org/support-policy
- Next.js package version: https://www.npmjs.com/package/next
- Next.js Node minimum: https://nextjs.org/learn/react-foundations/installation
- Next.js React support: https://nextjs.org/docs/messages/react-version
- React 19.3: https://react.dev/blog/2026/09/09/react-19-3
- React package version: https://www.npmjs.com/package/react
- TypeScript package version: https://www.npmjs.com/package/typescript
- Tailwind package version: https://www.npmjs.com/package/tailwindcss
- Better Auth package version: https://www.npmjs.com/package/better-auth
- Leaflet package version: https://www.npmjs.com/package/leaflet
- TypeScript support in Next.js: https://nextjs.org/docs/app/api-reference/config/typescript
- Next.js stable/security releases: https://nextjs.org/blog
- Tailwind v4 browser compatibility: https://tailwindcss.com/docs/upgrade-guide
- Railway framework support: https://docs.railway.com/languages-frameworks
- Railway PostgreSQL/PostGIS: https://docs.railway.com/databases/postgresql
- Railway Next.js guide: https://railway.com/guides/nextjs
- PostgreSQL supported versions: https://www.postgresql.org/support/versioning/
- Drizzle releases: https://orm.drizzle.team/docs/latest-releases
- Drizzle Kit package version: https://www.npmjs.com/package/drizzle-kit
- Drizzle ORM package version: https://www.npmjs.com/package/drizzle-orm
- Zod version: https://www.npmjs.com/package/zod
- pnpm installation: https://pnpm.io/installation
- Vitest version: https://www.npmjs.com/package/vitest
- ESLint version: https://www.npmjs.com/package/eslint
- Prettier version: https://www.npmjs.com/package/prettier
- OpenAI Node SDK version and runtime support: https://www.npmjs.com/package/openai
- PostgreSQL Node driver version: https://www.npmjs.com/package/pg
- Matching Next.js ESLint config version: https://www.npmjs.com/package/eslint-config-next
- Docker Desktop releases: https://docs.docker.com/desktop/release-notes/
