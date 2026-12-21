# SafeSOS Four-Person Team Plan

## Goal

Build one working demo in which a local risk is detected, checked by a person, approved by an authorized coordinator and communicated to affected residents. Four owners can work in parallel against the contracts below.

Names are placeholders until the team supplies its member names. Assign one primary owner per workstream and have another teammate review the handoff.

## Workstream ownership

| Owner | Workstream | Responsibilities | Deliverables |
|---|---|---|---|
| Person 1 | Web experience and PWA | Resident dashboard; daily briefing display; alert details; map/list; incident form and status; verifier task UI; admin review screens; responsive layout; English/Hindi/Marathi UI scaffolding; offline cache and report queue | Next.js application; reusable UI components; PWA manifest/service worker; IndexedDB queue; API integration hooks |
| Person 2 | Backend, database and access control | Next.js Route Handlers; PostgreSQL/PostGIS migrations; users/roles; alerts, incidents, reports, resources, tasks, notices, deliveries and audit APIs; validation, pagination, rate limits and idempotency; seed data | API service; migrations and indexes; OpenAPI document; role authorization; demo fixtures; API error contract |
| Person 3 | AI agent and review workflow | Grounded chatbot; source-aware summary; stale/conflicting data detection; tool calling; task drafting/assignment; verification state transitions; notice drafting; approval gate; audit of agent suggestions | Agent service/workflow; tool definitions; prompt and retrieval configuration; review/approval workflow; evaluation scenarios and sample outputs |
| Person 4 | Data integrations, notification and release | SACHET/CAP parser or labelled replay; IMD/CPCB source adapters or fixtures; scheduling and source health; map/geocoding provider setup; web push and SMS demo adapter; deployment; end-to-end demo rehearsal and release notes | Ingestion worker; normalized source records; notification adapters; environment/deployment configuration; source status panel; integration checklist |

All contributors use the same pinned Node.js/TypeScript stack on Windows or macOS. The version matrix, setup commands, Railway topology and fixture workflow are in [`10-development-and-railway.md`](10-development-and-railway.md). The macOS contributor can own any workstream and should pair with a Windows reviewer for a cross-platform review.

## Shared system contracts

### Canonical alert object

All teams use a common alert representation based on source fields. Keep the original payload available.

```json
{
  "id": "uuid",
  "source_id": "uuid",
  "source_alert_id": "string-or-null",
  "hazard_type": "heatwave|flood|air_quality|fire|water_shortage|traffic|public_safety|other",
  "headline": "string",
  "description": "string-or-null",
  "instruction": "string-or-null",
  "issuer": "string",
  "source_url": "https://...",
  "severity": "unknown|minor|moderate|severe|extreme",
  "urgency": "unknown|future|expected|immediate|past",
  "certainty": "unknown|unlikely|possible|likely|observed",
  "status": "active|updated|cancelled|expired|test|exercise",
  "issued_at": "ISO-8601 UTC",
  "effective_at": "ISO-8601 UTC-or-null",
  "expires_at": "ISO-8601 UTC-or-null",
  "geometry": "GeoJSON-or-null",
  "verification_state": "official|verified|unverified|stale",
  "fetched_at": "ISO-8601 UTC"
}
```

### Canonical incident state

```text
submitted -> under_review -> verified -> assigned -> in_progress -> resolved
                         \-> rejected
                         \-> merged into canonical incident
```

The state transition must be authorized by the backend. Community-submitted incidents begin unverified.

### Notice approval contract

```text
draft -> pending_approval -> approved -> queued -> published
                         \-> rejected
approved/queued/published -> cancelled or corrected (with audit event)
```

AI may create a draft and propose a target audience. Only an authorized human can approve locally generated high-impact public notices. A test notice carries `is_test=true` from creation through rendering and delivery.

### API conventions

- Base path `/api/v1`.
- JSON request and response bodies.
- UTC ISO-8601 timestamps.
- GeoJSON for map geometry.
- `Idempotency-Key` for report submissions and notification jobs.
- Stable error shape: `{ "error": { "code": "...", "message": "...", "request_id": "..." } }`.
- Every public record includes `source`, `updated_at` and a verification/status field where applicable.

## Cross-team handoffs

| Handoff | Owner | Consumer | Agreement |
|---|---|---|---|
| Database migrations and OpenAPI spec | Person 2 | Persons 1, 3 and 4 | Publish initial schema and sample payloads before UI/agent integration |
| Alert and report contracts | Person 2 | Persons 1, 3 and 4 | Keep fields and state names stable; propose changes in shared PR before changing |
| Source normalized records | Person 4 | Persons 2 and 3 | Connectors store provenance, source times, status and geometry; never silently discard raw source payload |
| Agent tool API | Person 3 | Persons 1 and 2 | Agent calls authenticated internal endpoints; backend enforces authorization |
| Approval state | Persons 2 and 3 | Persons 1 and 4 | API returns explicit pending/approved status; notification sender refuses unapproved notice |
| Notification delivery state | Persons 4 and 2 | Persons 1 and 3 | Return queued/sent/delivered/failed where provider supports; do not label a provider acceptance as handset delivery |
| Offline queue | Person 1 | Person 2 | Use client-generated UUID as idempotency key; sync returns canonical server record |
| Final demo | All | Judges/users | Use the same labelled replay scenario and ensure each screen shows source and time |

## Suggested implementation sequence

This is an order of integration, not a fixed calendar. The hackathon deadline was not present in the supplied materials.

1. **Agree on data contracts.** Person 2 publishes initial schema, role names and sample alert/report JSON. All owners build against it.
2. **Make the end-to-end path work with fixtures.** Person 4 supplies clearly labelled alert and AQI/weather fixtures. Person 2 persists them. Person 1 renders them. Person 3 creates a task and a draft notice.
3. **Connect the human loop.** Person 1 builds task/review screens. Person 2 enforces role permissions. Person 3 drives state transitions. Person 4 connects approved notices to demo channels.
4. **Add an actual source if access is available.** Person 4 plugs in a SACHET/CAP or IMD source. Confirm access/terms before relying on it. Keep replay fallback ready.
5. **Add offline mode and notification behavior.** Person 1 caches the latest approved content and queues reports. Person 4 tests push/SMS paths and clearly shows limitations.
6. **Rehearse and correct.** Run the acceptance criteria in the PRD, check demo labels, stale timestamps, approval enforcement and source links.

## Shared demo scenario

Use a clearly labelled practice heatwave warning for a selected North Maharashtra district. Seed three fictional water points. One point is stale and one has a conflicting report. The AI assigns a caretaker check. The caretaker confirms that one location is unavailable. A coordinator reviews and approves a bilingual update. The user dashboard shows the confirmed alternative and its last-checked time. Then turn off data/Wi-Fi to show cached content and queue one new report for synchronization.

Include a Delhi daily-safety view with AQI and an official or labelled replay traffic advisory. A separate fire or protest traffic-advisory fixture can demonstrate those hazard categories. Do not present fictional incidents as current real events.

## Definition of done by workstream

### Person 1

- Resident can select a location and see active information.
- Alert detail displays source, affected area, issue time, expiry and guidance.
- Report form submits and shows a status.
- Admin/verifier screens display review and task state.
- Offline view marks cached data and last refresh.

### Person 2

- Migrations create the agreed schema and geographic indexes.
- Public and admin endpoints enforce their intended access.
- Report submission and notification creation are idempotent.
- Approval and audit records cannot be bypassed through client-only checks.
- OpenAPI/specification and fixtures are shared with the team.

### Person 3

- Agent cites source/evidence in summaries and task proposals.
- Unverified reports remain visibly unverified.
- Agent cannot self-approve or publish critical notices.
- Chatbot reports unknown/stale information honestly and links to official sources.
- All agent tool calls and final decisions are traceable.

### Person 4

- At least one official source connector or labelled fixture works.
- Connector errors and last successful poll are visible.
- Push notification path works for opted-in demo device, or is clearly simulated.
- SMS path is enabled only when configured and consented, or clearly simulated.
- Deployment and test credentials do not expose secrets in the browser or repository.

## Team working rules

- Keep `main` releasable. Use short-lived branches and pull requests for implementation.
- Avoid editing shared schema/API contracts without notifying the other owners.
- Never commit `.env`, API keys, phone lists or private user data.
- Use synthetic data for screenshots and demos.
- Mark test alerts clearly in UI and notification text.
- Record decisions that affect user safety, data provenance or source interpretation.
- Escalate uncertain emergency wording to the coordinator instead of guessing.
