## 7. End-to-end workflows

### 7.1 Official warning to relevant users

1. Scheduler polls an approved feed or receives a source update.
2. Connector stores raw payload and fetch metadata.
3. Parser normalizes CAP or source-specific fields and validates required data.
4. System checks source identity, message status, update/cancel references, timestamps and geometry.
5. System deduplicates by source and source alert ID.
6. Official alert is displayed with original source attribution and authoritative instructions.
7. Geo service determines which saved areas overlap the warning.
8. Notification service prepares channel-specific messages and checks opt-in/preferences.
9. For original authenticated official alerts, the product may relay/display the alert according to connector policy. Any locally generated interpretation/advisory requires human approval.
10. Notification send events and failures are logged. User view shows source, issue time and expiry.
11. On alert update/cancel, system marks prior version accordingly and sends the change to targeted users.

### 7.2 Community incident report to verified update

1. Resident submits category, description, location and observed time.
2. API validates size, type, coordinate range, rate limits and consent.
3. System creates an unverified report and returns its status.
4. Duplicate detector links likely related reports to a canonical incident without erasing individual submissions.
5. AI agent compares the report with current official sources and other reports. It produces a rationale and confidence, not a public declaration.
6. Admin dashboard highlights new, high-risk or conflicting reports.
7. Authorized coordinator verifies, rejects, merges or requests evidence.
8. If follow-up is needed, agent creates a task for a responsible human and records deadline.
9. Verifier submits outcome and time-stamped evidence.
10. Agent drafts a notice using confirmed facts and approved guidance.
11. Authorized approver reviews wording, target area, language, channel and expiry.
12. Notification service publishes only after approval. It displays source/verification and status.
13. Incident remains open until resolved, expired or cancelled by an authorized user.
14. Audit log records every transition and actor.

### 7.3 Water-point verification during a heatwave

1. Official IMD/SACHET heat warning is active for the relevant district.
2. Agent searches resources in the affected wards and sorts by verification age.
3. A water point past its configured verification window becomes “Needs recheck.”
4. Agent assigns a check request to the listed caretaker.
5. Caretaker replies available/unavailable/unable to verify with timestamp.
6. Agent drafts resource status change and points out any conflicting resident report.
7. Coordinator approves the local status.
8. Residents see availability and the exact last-checked time.
9. When the next verification window expires, the resource becomes stale again.

### 7.4 Fire or public disturbance workflow

1. Official source or user report enters system, with source class retained.
2. Official information is shown as an official advisory. User reports remain unverified until review.
3. Admin verifies incident and affected area, or links to authoritative notice.
4. Agent prepares neutral, concise safety language using approved guidance and current road advisories.
5. Human approves public messaging and target geography.
6. Alert is sent with status/source/time and 112 action where relevant.
7. Admin can correct or cancel quickly. Every change links to the first notice.
8. Protest advisories communicate event-related travel disruption. A violent disturbance label requires authoritative confirmation or verified admin evidence.

### 7.5 Daily briefing workflow

1. Scheduler retrieves weather, AQI, active alerts, traffic advisories and local resource changes.
2. Data are filtered to a user-selected area and freshness policy.
3. Agent produces a short template-bound summary with source references.
4. System marks missing/stale sections and omits unsupported claims.
5. User sees the briefing on dashboard. Push summary is sent only if user has opted in.

### 7.6 Offline report and recovery workflow

1. Device loses internet access.
2. Cached page opens and shows last refresh time and offline state.
3. User reads cached official notice and safety guidance.
4. User drafts a report. App stores it locally with client-generated UUID and captured time.
5. On reconnect, client submits queued reports with idempotency key.
6. Server accepts one canonical report and returns server status.
7. Client clears only confirmed queue items and retains failed items for retry.
