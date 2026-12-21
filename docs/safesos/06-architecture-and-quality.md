## 10. Technical architecture

### 10.1 Recommended hackathon stack

| Layer | Recommended choice | Reason |
|---|---|---|
| Web client | Next.js, React, TypeScript | Responsive web/PWA and shared type definitions |
| Styling/components | Tailwind CSS, accessible component library | Fast responsive interface |
| Backend API | FastAPI (Python) | Strong fit for data parsing, GIS and AI orchestration |
| Database | Supabase PostgreSQL + PostGIS | Relational data, geography queries and auth integration |
| Authentication | Supabase Auth | User/admin sessions; enforce roles server-side |
| AI | One provider API (OpenAI or Gemini), structured outputs/tool calling | Summarization, retrieval and task drafting |
| Workflow | Database-backed state machine; optional LangGraph if useful | Recoverable multi-step tasks with human wait states |
| Retrieval | PostgreSQL full-text/pgvector over approved guidance | Grounded chatbot and source retrieval |
| Mapping | Leaflet + OpenStreetMap or approved hosted tile provider | Interactive map with replaceable provider |
| Ingestion worker | Python scheduled worker; Celery/Redis only if needed | Feed polling, scraping and parsing |
| Offline | PWA service worker + IndexedDB | Cache app shell/guidance and queue reports |
| Push | Web Push or Firebase Cloud Messaging | Browser/device notifications, permission-based |
| SMS | Configured Indian SMS gateway | Fallback where mobile SMS service is available |
| Hosting | Vercel frontend, managed backend/database such as Render/Railway/Supabase | Rapid deployment; confirm regions and quotas |
| Monitoring | Structured logs, error tracking and connector health dashboard | Diagnose failed sources and delivery |

Keep secrets on the server. Keep the prototype to one AI model and a few well-scoped tools. The agent should not control permissions or publish critical notices by itself.

### 10.2 Logical components

1. Web/PWA client.
2. API and identity service.
3. Source connector and ingestion scheduler.
4. Normalizer, deduplicator and geospatial matcher.
5. PostgreSQL/PostGIS datastore.
6. AI agent orchestration and approved guidance retrieval.
7. Human task/review dashboard.
8. Notification queue and channel adapters.
9. Offline client queue and synchronization endpoint.
10. Audit and source health monitoring.

## 11. Risk scoring and prioritization

SafeSOS should relay source severity faithfully. A separate internal priority score may help admins sort work, but it must be identified as a SafeSOS prioritization aid rather than an official severity.

Suggested initial rule inputs:

- Official urgency/severity/certainty.
- Alert validity and age.
- Affected population or geographic match.
- Community report count and recency.
- Verification status.
- Vulnerable resource or facility impact.
- Source reliability class.

For the prototype, use transparent rules and show the inputs. Do not let an opaque model independently declare emergencies or label a protest violent.

## 12. Non-functional requirements

| Area | Requirement |
|---|---|
| Accessibility | Mobile-first, keyboard usable, readable contrast, screen-reader labels, text alternatives to map-only content |
| Performance | Core dashboard should render quickly on a mid-range phone and low-bandwidth connection; use compact payloads and lazy-load maps |
| Availability | Display source freshness; gracefully degrade when source/API is unavailable |
| Security | HTTPS; server-side authorization; secrets protected; rate limiting; input validation; secure uploads |
| Privacy | Collect minimal data; location use is permission-based; explain sharing; retention/deletion controls |
| Reliability | Idempotent alert delivery; retry with backoff; preserve source records and audit events |
| Safety | Clearly distinguish official, verified, unverified, stale, test and expired records |
| Localization | English, Hindi and Marathi UI and templates; preserve original alert text |
| Observability | Connector health, ingestion lag, failed parsing, notification retries and audit lookup |
| Scalability | Geographic indexing; pagination; background notification delivery; avoid synchronous fan-out |
| Recovery | Backups and export procedures for production; prototype shows safe state after worker restart |
| Content integrity | Source URL, issuer, issued/effective/expiry times and CAP status retained |
