## 8. Proposed APIs and integrations

External-source access, quotas, licensing and authentication must be confirmed before implementation. Treat this table as an integration plan, not a claim that every endpoint is unrestricted or guaranteed available.

| Source/API | Data/use | Proposed method | Notes |
|---|---|---|---|
| NDMA SACHET | Official geo-targeted alerts, instructions, contacts | CAP/RSS feed and documented XML interpretation | Verify current feed URL, polling limits and distribution terms. SACHET describes alerts across channels and publishes a CAP guide. |
| IMD public API reference | Weather warnings/forecast, district nowcast, heat warnings | Official API where credentials/access permit; otherwise source page or recorded fixture | Confirm key, endpoint list, rate limits and reuse conditions. |
| CPCB National AQI | AQI category and pollutant measurements | Official portal/API if available to project; otherwise manually imported fixture for prototype | Preserve station, observation time and measured pollutants. AQI has six categories and uses pollutant sub-indices. |
| Maharashtra GSDA | Groundwater levels and scarcity context | Official portal/data publication; manual dataset if no feed | Groundwater trends do not verify a specific tap's current availability. |
| Delhi Traffic Police | Road diversions/advisories | Official advisory page or feed if available | Treat as advisory; ground police/barricade directions take precedence. |
| PIB | Government releases and policy announcements | Search/manual reference, or permitted RSS if available | Not the real-time incident alert source. |
| Geocoding/maps | Address search, map rendering and boundaries | OpenStreetMap tiles with Leaflet; geocoder selected after terms review | Respect tile/geocoder usage policies. Consider hosted provider for production. |
| SMS provider | Opted-in alert SMS | Provider API, e.g. Indian transactional SMS provider | Requires sender registration, templates, credentials and applicable compliance setup. Do not promise delivery. |
| Browser Push | User-approved web push | Web Push or Firebase Cloud Messaging | Requires permission, supported browser and network connectivity. |
| Emergency number | Call action for 112 | `tel:112` deep link | It initiates a call action where supported. It does not send dispatch data from SafeSOS. |
| AI model | Summaries, task suggestions and chatbot | Provider server API with tool calling / structured output | No secret keys in browser. Keep approval and authorization in application code. |

### 8.1 CAP fields to preserve

The connector should preserve the relevant CAP information, including identifier, sender, sent time, status, message type, scope, category, event, urgency, severity, certainty, effective time, onset, expiry, headline, description, instruction, contact and affected area. Keep original payload for audit and parser improvements. Do not invent missing fields.

### 8.2 Internal REST API proposal

Base path: `/api/v1`. Use JSON, UTC ISO-8601 timestamps, pagination, role authorization and an `Idempotency-Key` header for mutation retries.

| Method/path | Purpose | Access |
|---|---|---|
| `GET /locations/search?q=` | Find/select locality | Public |
| `GET /dashboard?lat=&lon=` | Daily summary, alerts and resources | Public or authenticated |
| `GET /alerts?bbox=&status=&hazard=` | Query current alerts | Public |
| `GET /alerts/{alert_id}` | Alert detail and provenance | Public |
| `GET /map/features?bbox=&layers=` | GeoJSON map features | Public |
| `GET /resources?bbox=&type=` | Nearby facilities/resources | Public |
| `GET /guidance?hazard=&phase=&lang=` | Approved safety instructions | Public |
| `POST /reports` | Submit incident report | Public with rate limiting |
| `GET /reports/{report_id}` | Check own report status via scoped token | Reporter/admin |
| `POST /reports/{id}/evidence` | Add evidence | Reporter/admin |
| `GET /tasks?status=&assignee=` | List verification tasks | Authenticated coordinator/verifier |
| `POST /tasks/{id}/response` | Submit verification result | Assigned verifier |
| `POST /admin/reports/{id}/decision` | Verify/reject/merge/assign | Coordinator/admin |
| `POST /admin/alerts/drafts` | Create notice draft | Coordinator/admin/agent service |
| `POST /admin/alerts/{id}/approve` | Approve notice | Authorized approver |
| `POST /admin/alerts/{id}/publish` | Publish approved notice | Authorized service/admin |
| `POST /admin/alerts/{id}/cancel` | Correct/cancel alert | Authorized admin |
| `GET /notifications` | User notification history | Authenticated user |
| `POST /preferences` | Save language, area and channel preferences | Authenticated user |
| `POST /chat` | Ask grounded chatbot question | Public with rate limiting |
| `GET /admin/source-health` | Ingestion/connector health | Admin |
| `GET /admin/audit-events` | Search audit history | Admin/auditor |

API errors should use stable codes, safe human-readable messages and a request ID. Never return provider secrets or internal stack traces.
