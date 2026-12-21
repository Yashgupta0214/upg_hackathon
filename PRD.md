# SafeSOS Product Requirements Document

**Version:** 1.0  
**Status:** Hackathon product specification  
**Product:** SafeSOS — Hyperlocal Emergency and Everyday Safety  
**Primary users:** Residents, commuters, local coordinators, administrators and public authorities

## 1. Executive summary

SafeSOS is a mobile-friendly web application that helps people understand risks near them, decide what to do, find relevant local resources and report changing conditions. It covers daily concerns and sudden emergencies, including extreme heat, flash floods, severe air pollution, drought and water scarcity, erratic weather, fire, road disruptions, protests and verified violent disturbances.

The product combines official warnings, environmental information, authorized public advisories and community reports. An AI agent monitors these inputs, summarizes them, detects missing or conflicting local information, prepares verification tasks and drafts user notices. People confirm local conditions and approve high-impact public messages. Each notice carries its source, affected area, verification state and update time.

The hackathon prototype should demonstrate a complete loop: ingest a warning, identify affected users or resources, request local verification, obtain a human decision, send an update and record the outcome. It should provide a daily safety dashboard, an incident map, safety guidance, community reporting, administrative controls and offline access to previously saved information.

## 2. Source requirements and scope

### 2.1 Requirements from the hackathon brief

The supplied deck calls for a **web-based Agentic AI solution** that turns hyperlocal risks into practical coordinated action. It identifies extreme heatwaves, flash floods and severe air-quality spikes in Delhi and North India, along with drought stress, water scarcity and erratic weather in North Maharashtra. It highlights one-way alerts, scattered or hard-to-understand information, unreliable networks, risk of false alarms, and the need for human oversight.

### 2.2 Requirements from the user's handwritten notes

The notes identify these modules and concepts:

1. Data gathering through APIs, a scraper and user/community reports, with mapping and weather/AQ information noted.
2. Monitoring and dashboards for users and administrators.
3. Push notifications and alerts for users.
4. Static Do's and Don'ts guidance.
5. Assignment and routing with both humans and agents.
6. Offline notifications, with SMS or another notification fallback noted.
7. An AI bot or LLM.
8. Stakeholders including admins/authorities, local people based on location, and government services such as police.
9. Daily information about expected conditions, continuous monitoring, a centralized dashboard and map access.
10. Human-in-the-loop approval and manual intervention.
11. Push notifications and alarming alerts for extreme events/disasters.

The handwritten notes contain crossed-out/unclear annotations around one model name and one stakeholder entry. This PRD does not infer those details.

### 2.3 Additional user-requested hazards

The user subsequently asked to include fire warnings, riots or protests, and guidance that helps people avoid harm. SafeSOS therefore includes fire alerts and public-gathering/traffic safety. A peaceful protest is not inherently an emergency. The product describes verified restrictions, disruptions and safety notices neutrally. It labels violent incidents only when an authoritative source confirms them or an administrator verifies evidence.

### 2.4 Product boundary

SafeSOS informs, coordinates verification and helps users reach official services. It is not an emergency service, dispatch centre, official warning authority, fire detector, air-quality sensor network or replacement for police, fire, medical or disaster-management instructions. The prototype may simulate integrations that require credentials or authorization, but simulated records must be clearly marked.

The challenge does not specify contest submission rules, scoring, deadline, team size, mandatory AI provider or compulsory production integrations. Those remain organizer-specific and should not be represented as product requirements.

## 3. Product goals and success measures

### 3.1 Goals

- Make relevant local warnings understandable and actionable.
- Combine official information with verified local conditions.
- Help people find available local resources, such as water points, shelters, hospitals and safe public facilities.
- Make it easy to report hazards and track what happens to the report.
- Use AI for monitoring, summarization, follow-up and task preparation while retaining human approval for consequential actions.
- Provide useful cached information when a device loses internet access.
- Support everyday safety and multiple emergency types in one product.

### 3.2 Prototype success measures

| Measure | Definition | Hackathon target |
|---|---|---|
| Alert comprehension | Test user can identify the hazard, affected area, action and expiry from the notice | At least 4 of 5 test users answer all four correctly |
| Verification completion | Assigned demo task reaches a human-confirmed result | Complete in the demo flow |
| Human approval enforcement | Public high-impact notice cannot be published without an authorized approval record | 100% of such demo notices require approval |
| Source traceability | Every official alert and published local update displays source and time | 100% in demo data |
| Freshness visibility | User can see last updated/verified time and stale state | 100% of resource cards |
| Offline access | Previously saved notice and safety guidance load with data/Wi-Fi off | Demonstrate on one device |
| Duplicate handling | Repeated submission/retry does not create duplicate public incident or SMS | One canonical incident in demo |
| Task turnaround | Time between report and verified update is recorded | Display measured demo value |

These are proposed prototype targets, not organizer-provided judging criteria.

## 4. Personas and permissions

| Persona | Needs | Permissions |
|---|---|---|
| Resident | Understand nearby risks, receive relevant alerts, find help, report conditions | View public data; submit reports; manage own preferences |
| Commuter | Check hazards and official diversions along planned travel | View map, notices and routes/advisories |
| Local verifier/caretaker | Receive assigned check requests and submit current conditions | Read assigned tasks; add verification evidence; update task state |
| Community coordinator | Review reports and coordinate local response | Verify reports; assign tasks; draft/edit notices; approve if granted role |
| Administrator | Monitor system and manage content and users | Manage roles, sources, tasks, alerts and audit history |
| Authority operator | Provide or approve official information within an authorized arrangement | Restricted authority-specific publishing actions |
| AI agent | Monitor approved inputs and prepare actions | Read scoped data; invoke approved tools; draft/assign permitted tasks; cannot independently declare or publish critical alerts |

Role assignment must follow least privilege. Administrative actions require authenticated users and must be recorded.

## 5. Hazard coverage and information needs

| Hazard or issue | Primary data | SafeSOS response |
|---|---|---|
| Heatwave/extreme heat | Official warning, temperature/forecast, local resource status | Explain official guidance; show verified water/cooling resources; request stale-status checks |
| Flash flood/heavy rain | Official warning, affected geography, rainfall/water-level feed where available, verified reports | Show affected area and official instructions; surface verified closures; flag conflicting route information |
| Air pollution | CPCB AQI/monitoring data, station and observation time | Show AQI category, station distance/time and approved precautions |
| Drought/water scarcity | Official/local shortage advisories, supply schedules, verified water point status, groundwater context | Show last-confirmed availability and route local checks |
| Erratic weather | IMD forecast and warning feeds | Daily briefing and relevant short-term alerts |
| Fire | Official emergency reports and verified reports | Show confirmed incident, affected area, official evacuation/avoidance directions and emergency contact |
| Protest/rally | Official traffic/police advisories, event notice where reliable | Show road closures, diversions and travel disruption neutrally |
| Violent disturbance/riot | Official police or district warning; verified authoritative updates | Show source, scope and official instructions; avoid unverified labels or inflammatory content |
| Other hazards | SACHET/authority warnings such as lightning, thunderstorm, earthquake, landslide, gas or chemical incident | Relay source guidance with expiry and affected area; use approved static guidance |
| Everyday hazards | Verified reports about water outage, road damage, fallen tree, power hazard, traffic disruption | Create report, verification task, status update and closure record |

The system must distinguish official measurements or warnings from community observations. A district warning does not establish a street-level condition.

## 6. Functional requirements

Priority labels: **P0** required in the hackathon prototype, **P1** valuable if time permits, **P2** future extension.

### 6.1 Account, location and preferences

- **FR-001 (P0):** Users can view public information without creating an account.
- **FR-002 (P0):** Users can select a location manually by city, district, locality or map pin.
- **FR-003 (P0):** The app can request device location permission and explain its use before reading GPS coordinates.
- **FR-004 (P0):** Users can choose a primary language. Initial languages are English, Hindi and Marathi.
- **FR-005 (P1):** Users can save multiple places such as home, work and college.
- **FR-006 (P1):** Users can select notification channels and hazard categories.
- **FR-007 (P1):** Users can remove saved locations, contact details and account data.

### 6.2 User dashboard and daily briefing

- **FR-010 (P0):** Show location, last data refresh, active alerts, daily weather and available AQI information.
- **FR-011 (P0):** Show hazard type, source, affected area, issue time, validity/expiry and recommended actions.
- **FR-012 (P0):** Show nearby verified resources and their last-confirmed time.
- **FR-013 (P0):** Display an everyday safety summary, including today's conditions and relevant disruptions.
- **FR-014 (P1):** Generate a personalized daily briefing from source-attributed data for saved locations.
- **FR-015 (P0):** Allow users to switch between map and accessible list views.
- **FR-016 (P0):** Show offline/last-synced state and mark stale information.

### 6.3 Map and resources

- **FR-020 (P0):** Map alert areas, incidents, resource points and official road advisories.
- **FR-021 (P0):** Map markers expose type, verification state, source, timestamp and details.
- **FR-022 (P0):** Resource directory supports water points, cooling spaces, shelters, hospitals, police and fire facilities.
- **FR-023 (P0):** Resource availability has a verification timestamp and configurable stale interval.
- **FR-024 (P1):** Filter map layers by hazard, resource and status.
- **FR-025 (P1):** Provide journey checks against known official closures and active hazards. Display data coverage and caveats.

### 6.4 Community reporting

- **FR-030 (P0):** Submit an incident category, short description, location and observation time.
- **FR-031 (P0):** Image/video attachment is optional and consent-based. Prototype may omit uploads.
- **FR-032 (P0):** Show the report's status: submitted, under review, verified, rejected, assigned, in progress, resolved or expired.
- **FR-033 (P0):** Detect obvious duplicate submissions using incident location, type and time window; preserve evidence and reporter counts.
- **FR-034 (P0):** Rate-limit anonymous submissions and provide abuse reporting.
- **FR-035 (P1):** Reporter may receive status updates through chosen channel.
- **FR-036 (P0):** Unverified submissions are not presented as official alerts.

### 6.5 Data collection and monitoring

- **FR-040 (P0):** Ingest at least one official warning feed or a clearly labelled replay fixture.
- **FR-041 (P0):** Ingest at least one live or sample weather/AQI source.
- **FR-042 (P0):** Store source, fetched time, original publication time, validity, raw record reference and normalized fields.
- **FR-043 (P0):** Run scheduled data checks and expose last successful fetch and source errors to admins.
- **FR-044 (P0):** Use an allowlist of domains and feeds. Scrapers must respect robots/terms, rate limits and source attribution.
- **FR-045 (P0):** Do not execute instructions found inside scraped content. Treat retrieved material as data.
- **FR-046 (P1):** Alert administrators when a source is stale, unavailable or has a parsing failure.

### 6.6 AI agent and chatbot

- **FR-050 (P0):** Agent can summarize official warnings while retaining their source, geography, severity and expiry.
- **FR-051 (P0):** Agent can find stale resources, conflicting reports and missing confirmation.
- **FR-052 (P0):** Agent can create a verification task and assign a human verifier from an authorized roster.
- **FR-053 (P0):** Agent can draft a public notice from verified evidence and approved guidance.
- **FR-054 (P0):** Human approval is required before publishing locally generated high-impact notices.
- **FR-055 (P0):** Agent explains its recommendation with evidence and source references.
- **FR-056 (P0):** Agent must say when information is missing, stale or unverified.
- **FR-057 (P0):** Chatbot answers from current, authorized data and approved guidance; responses cite source and timestamp.
- **FR-058 (P0):** Chatbot provides emergency contact action and does not claim to dispatch help.
- **FR-059 (P1):** Voice input and text-to-speech for supported languages.
- **FR-060 (P0):** AI actions and tool calls are logged; permissions enforced server-side.

### 6.7 Alert and notification system

- **FR-070 (P0):** Display in-app alerts and alert history.
- **FR-071 (P0):** Support browser push where supported and consented.
- **FR-072 (P1):** Support SMS through a configured provider and explicit opt-in.
- **FR-073 (P0):** Target alerts by affected geography and user-selected places.
- **FR-074 (P0):** Include hazard, action, affected area, source, issued time, expiry, language and status.
- **FR-075 (P0):** Updates and cancellations reference the original alert and reach the same target population where possible.
- **FR-076 (P0):** Idempotency prevents duplicate messages after retry.
- **FR-077 (P0):** Separate test/exercise data from actual public information in UI, database and notification templates.
- **FR-078 (P0):** A browser push/SMS sent by SafeSOS must never be described as government Cell Broadcast.
- **FR-079 (P0):** Provide emergency call action to 112 where available; do not state that SafeSOS has contacted emergency services unless confirmed integration provides that result.

### 6.8 Offline and network recovery

- **FR-080 (P0):** Cache the application shell, approved safety guidance, emergency contacts and most recent notices.
- **FR-081 (P0):** Show cached timestamp and a visible offline indicator.
- **FR-082 (P0):** Allow offline draft reports and queue them locally with a unique idempotency key.
- **FR-083 (P0):** Synchronize queued reports after reconnecting and prevent duplicate creation.
- **FR-084 (P0):** Never imply a new online alert can reach a fully disconnected device.
- **FR-085 (P1):** SMS provider can send approved notices to opted-in recipients when SMS network service works.

### 6.9 Admin, coordination and routing

- **FR-090 (P0):** Admin dashboard shows incidents, alerts, verification tasks, source health and notification status.
- **FR-091 (P0):** Admin can verify, reject, merge, assign, resolve and annotate reports.
- **FR-092 (P0):** Task routing identifies accountable human role and due time.
- **FR-093 (P0):** Admin can edit, approve, reject, publish, update and cancel notices.
- **FR-094 (P0):** Emergency or public safety changes create an immutable audit event.
- **FR-095 (P0):** Manual override can halt queued notices or mark them corrected.
- **FR-096 (P1):** Authorized authority accounts have scoped source/area permissions.
- **FR-097 (P0):** SafeSOS offers links/call actions to official services. Direct emergency dispatch is out of prototype scope absent authorized integration.

### 6.10 Static safety guidance

- **FR-100 (P0):** Search and browse approved Do's and Don'ts by hazard and before/during/after phase.
- **FR-101 (P0):** Guidance records have source, reviewed date, language and revision status.
- **FR-102 (P0):** Safety guidance remains accessible offline once cached.
- **FR-103 (P0):** Agent retrieves and summarizes approved guidance. A human approves material changes to guidance.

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

## 9. Database schema

Use PostgreSQL with PostGIS for geographic queries. All timestamps are `timestamptz` in UTC. Store language tags using BCP 47 where possible. Enable row-level security for user-owned records. High-risk status transitions should be performed through server-side functions or a trusted backend, not directly from the browser.

### 9.1 Core identity and location tables

```sql
create table app_users (
  id uuid primary key,
  display_name text,
  phone_e164 text unique,
  email citext unique,
  preferred_language text not null default 'en-IN',
  role text not null default 'resident'
    check (role in ('resident','verifier','coordinator','admin','authority')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table saved_locations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references app_users(id) on delete cascade,
  label text not null,
  locality text,
  district text,
  state text,
  country_code char(2) not null default 'IN',
  geom geography(point,4326) not null,
  geocode_source text,
  is_primary boolean not null default false,
  created_at timestamptz not null default now()
);

create table notification_preferences (
  user_id uuid primary key references app_users(id) on delete cascade,
  web_push_enabled boolean not null default false,
  sms_enabled boolean not null default false,
  hazard_types text[] not null default '{}',
  quiet_hours_start time,
  quiet_hours_end time,
  updated_at timestamptz not null default now()
);

create table push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references app_users(id) on delete cascade,
  endpoint text not null unique,
  p256dh_key text not null,
  auth_key text not null,
  created_at timestamptz not null default now(),
  last_success_at timestamptz
);
```

### 9.2 Source and alert tables

```sql
create table data_sources (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  source_type text not null check (source_type in ('api','cap_feed','rss','web_page','manual','community')),
  base_url text,
  authority_name text,
  enabled boolean not null default true,
  polling_interval_seconds integer,
  terms_url text,
  last_attempt_at timestamptz,
  last_success_at timestamptz,
  health_status text not null default 'unknown'
    check (health_status in ('healthy','degraded','failed','unknown')),
  created_at timestamptz not null default now()
);

create table source_records (
  id uuid primary key default gen_random_uuid(),
  source_id uuid not null references data_sources(id),
  external_id text,
  payload_hash text not null,
  raw_payload jsonb not null,
  fetched_at timestamptz not null default now(),
  published_at timestamptz,
  parser_version text,
  parse_status text not null check (parse_status in ('parsed','partial','failed')),
  parse_error text,
  unique(source_id, payload_hash)
);

create table alerts (
  id uuid primary key default gen_random_uuid(),
  source_id uuid references data_sources(id),
  source_record_id uuid references source_records(id),
  external_alert_id text,
  hazard_type text not null,
  event_name text not null,
  headline text not null,
  description text,
  instruction text,
  issuer text,
  source_url text,
  language text not null default 'en-IN',
  severity text check (severity in ('unknown','minor','moderate','severe','extreme')),
  urgency text check (urgency in ('unknown','future','expected','immediate','past')),
  certainty text check (certainty in ('unknown','unlikely','possible','likely','observed')),
  source_status text,
  message_type text,
  alert_status text not null default 'active'
    check (alert_status in ('draft','pending_review','active','updated','cancelled','expired','test','exercise')),
  issued_at timestamptz,
  effective_at timestamptz,
  onset_at timestamptz,
  expires_at timestamptz,
  geometry geography(multipolygon,4326),
  replaces_alert_id uuid references alerts(id),
  original_payload jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(source_id, external_alert_id)
);

create index alerts_geometry_idx on alerts using gist(geometry);
create index alerts_status_expiry_idx on alerts(alert_status, expires_at);
```

### 9.3 Incident, verification and task tables

```sql
create table incidents (
  id uuid primary key default gen_random_uuid(),
  hazard_type text not null,
  title text not null,
  description text,
  geom geography(point,4326) not null,
  affected_area geography(multipolygon,4326),
  status text not null default 'reported'
    check (status in ('reported','under_review','verified','assigned','in_progress','resolved','rejected','expired')),
  verification_state text not null default 'unverified'
    check (verification_state in ('unverified','under_review','verified','conflicting','rejected')),
  severity text,
  observed_at timestamptz,
  first_reported_at timestamptz not null default now(),
  last_reported_at timestamptz not null default now(),
  verified_at timestamptz,
  resolved_at timestamptz,
  canonical_incident_id uuid references incidents(id),
  created_by uuid references app_users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index incidents_geom_idx on incidents using gist(geom);
create index incidents_area_idx on incidents using gist(affected_area);
create index incidents_status_idx on incidents(status, hazard_type, observed_at);

create table incident_reports (
  id uuid primary key default gen_random_uuid(),
  incident_id uuid references incidents(id),
  reporter_id uuid references app_users(id) on delete set null,
  client_submission_id uuid not null unique,
  category text not null,
  description text not null,
  geom geography(point,4326) not null,
  observed_at timestamptz,
  submitted_at timestamptz not null default now(),
  report_status text not null default 'submitted'
    check (report_status in ('submitted','under_review','verified','rejected','merged','resolved')),
  consent_to_contact boolean not null default false,
  created_at timestamptz not null default now()
);

create table evidence_items (
  id uuid primary key default gen_random_uuid(),
  incident_id uuid references incidents(id) on delete cascade,
  report_id uuid references incident_reports(id) on delete cascade,
  submitted_by uuid references app_users(id) on delete set null,
  evidence_type text not null check (evidence_type in ('text','image','video','official_link','field_check')),
  storage_key text,
  external_url text,
  note text,
  observed_at timestamptz,
  created_at timestamptz not null default now()
);

create table verification_tasks (
  id uuid primary key default gen_random_uuid(),
  incident_id uuid references incidents(id) on delete cascade,
  resource_id uuid,
  assigned_to uuid references app_users(id),
  created_by uuid references app_users(id),
  assigned_role text,
  task_type text not null,
  prompt text not null,
  status text not null default 'open'
    check (status in ('open','accepted','submitted','reviewed','cancelled','expired')),
  due_at timestamptz,
  response jsonb,
  submitted_at timestamptz,
  reviewed_by uuid references app_users(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

create index verification_tasks_queue_idx on verification_tasks(status, due_at, assigned_to);
```

### 9.4 Resources and safety guidance

```sql
create table resources (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  resource_type text not null,
  address text,
  geom geography(point,4326) not null,
  phone text,
  operating_hours jsonb,
  availability text not null default 'unknown'
    check (availability in ('available','unavailable','limited','unknown','needs_recheck')),
  availability_note text,
  last_verified_at timestamptz,
  verification_interval_minutes integer,
  verified_by uuid references app_users(id),
  authoritative_source_id uuid references data_sources(id),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index resources_geom_idx on resources using gist(geom);
create index resources_type_availability_idx on resources(resource_type, availability);

alter table verification_tasks add constraint verification_task_resource_fk
  foreign key (resource_id) references resources(id);

create table guidance_articles (
  id uuid primary key default gen_random_uuid(),
  hazard_type text not null,
  phase text not null check (phase in ('before','during','after','everyday')),
  language text not null,
  title text not null,
  body_md text not null,
  source_name text not null,
  source_url text not null,
  reviewed_at timestamptz,
  version integer not null default 1,
  status text not null default 'draft' check (status in ('draft','approved','retired')),
  approved_by uuid references app_users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(hazard_type, phase, language, version)
);
```

### 9.5 Notices, delivery and audit

```sql
create table notices (
  id uuid primary key default gen_random_uuid(),
  alert_id uuid references alerts(id),
  incident_id uuid references incidents(id),
  notice_type text not null,
  language text not null,
  title text not null,
  body text not null,
  target_geometry geography(multipolygon,4326),
  target_user_ids uuid[],
  status text not null default 'draft'
    check (status in ('draft','pending_approval','approved','queued','published','cancelled','expired')),
  is_test boolean not null default false,
  source_summary jsonb not null default '[]',
  expires_at timestamptz,
  created_by uuid references app_users(id),
  approved_by uuid references app_users(id),
  approved_at timestamptz,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table notification_deliveries (
  id uuid primary key default gen_random_uuid(),
  notice_id uuid not null references notices(id) on delete cascade,
  user_id uuid references app_users(id) on delete set null,
  channel text not null check (channel in ('in_app','web_push','sms','email','voice')),
  destination_hash text,
  provider_message_id text,
  idempotency_key text not null unique,
  status text not null default 'queued'
    check (status in ('queued','sent','delivered','failed','acknowledged','expired')),
  attempt_count integer not null default 0,
  last_attempt_at timestamptz,
  delivered_at timestamptz,
  error_code text,
  created_at timestamptz not null default now()
);

create table audit_events (
  id bigserial primary key,
  actor_user_id uuid references app_users(id) on delete set null,
  actor_type text not null check (actor_type in ('user','admin','authority','agent','system')),
  action text not null,
  entity_type text not null,
  entity_id uuid,
  before_state jsonb,
  after_state jsonb,
  reason text,
  request_id text,
  created_at timestamptz not null default now()
);
```

### 9.6 Agent runs and daily observations

```sql
create table agent_runs (
  id uuid primary key default gen_random_uuid(),
  agent_name text not null,
  trigger_type text not null,
  trigger_id uuid,
  status text not null check (status in ('running','completed','failed','needs_human')),
  input_refs jsonb not null default '[]',
  output_summary text,
  proposed_actions jsonb not null default '[]',
  model_provider text,
  model_name text,
  prompt_version text,
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  error_code text
);

create table observations (
  id uuid primary key default gen_random_uuid(),
  source_id uuid references data_sources(id),
  location geography(point,4326),
  metric text not null,
  value_numeric double precision,
  value_text text,
  unit text,
  category text,
  observed_at timestamptz not null,
  fetched_at timestamptz not null default now(),
  source_record_id uuid references source_records(id),
  metadata jsonb not null default '{}'
);

create index observations_location_idx on observations using gist(location);
create index observations_metric_time_idx on observations(metric, observed_at desc);
```

Sensitive payload fields must be minimized. Keep phone numbers and precise user locations out of general analytics and AI prompts unless strictly required and consented. Configure retention and deletion policies before launch.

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

## 13. Safety, trust and abuse controls

- Official warnings retain original source and wording; SafeSOS summaries are visibly labelled as summaries.
- Test and exercise messages are never shown as active real emergencies.
- User reports are labelled unverified until reviewed.
- Reports about riots, violence, fires or evacuation are never mass-broadcast solely on an AI model's conclusion.
- Notices expire or are rechecked according to source validity. Expired information is not presented as current.
- In conflicting information, show the conflict and direct users to the authoritative source or human-reviewed update.
- The UI links to emergency services and does not claim to dispatch assistance.
- Minimize public display of personal data, precise reporter identity and sensitive locations.
- Rate limit, flag spam and support correction/cancellation.
- Log who approved and changed public messages.
- Use static, reviewed guidance rather than model-invented emergency instructions.

## 14. UX requirements and key screens

1. **Home dashboard:** daily conditions, active alerts, source/freshness labels, nearby resources and emergency shortcut.
2. **Map/list view:** hazards, traffic advisories, services and community reports, filterable by layer.
3. **Alert detail:** plain-language summary, original source, affected area, severity/urgency, timing, actions, expiry and share/call controls.
4. **Report form:** hazard type, location, observed time, description and optional evidence.
5. **Report status:** current state, next step and timestamps.
6. **AI assistant:** grounded answers with sources and clear uncertainty.
7. **Admin operations dashboard:** map, reports, active warnings, stale resources, open tasks, source health and send queue.
8. **Review/approval screen:** original evidence, AI draft, target area, translations, source links and approve/edit/reject actions.
9. **Verifier task screen:** assigned question, resource/incident, response choices and evidence submission.
10. **Offline view:** cached information and freshness label, queued report state.

## 15. Acceptance criteria

The prototype is ready to present when:

1. A user can select a location and see location-relevant weather/air-quality data or labelled sample data.
2. An official alert or clearly labelled replay appears with source, time, area and expiry.
3. The dashboard supports heat, flood, air quality, water shortage, fire and public safety categories in its data model and UI filters.
4. A user can submit an incident report, receive a report ID and see its verification state.
5. The AI identifies a stale resource or conflicting report and proposes a verification task with an evidence-based explanation.
6. A human verifier can submit a response and a coordinator can review it.
7. An AI-drafted high-impact public notice cannot be published before authorized approval.
8. An approved notice can be sent in-app and by browser push to opted-in demo users. SMS can be simulated if provider credentials are unavailable, with simulation clearly labelled.
9. Duplicate retries do not create duplicate incidents or notification sends.
10. Offline mode shows cached instructions/notices, age and connectivity status. An offline report synchronizes once after reconnecting.
11. Test messages are visually distinct from real data.
12. Audit history shows agent action, human approval, publication and correction.
13. The app provides a 112 call action and accurately describes its scope.
14. The demo includes everyday safety and emergency scenarios in the target regions.

## 16. Prototype scenario and sample data plan

Use fictional sample facilities and clearly labelled replay alerts for the hackathon. Do not present invented incidents or resources as real.

### Scenario A — Delhi daily safety

- Select a Delhi locality.
- Show an AQI observation with station and timestamp, weather and an official or replay traffic advisory.
- Generate a short source-linked daily briefing.
- Map relevant advisory and nearby services.

### Scenario B — Heat and water shortage in North Maharashtra

- Load a heat warning replay for a selected district.
- Include three fictional water points with different last-checked times.
- Agent flags one stale record and creates a caretaker task.
- Caretaker reports a point unavailable.
- Coordinator approves an updated local notice.
- Residents see the update with verification and freshness timestamp.

### Scenario C — Fire or protest traffic disruption

- Load a clearly labelled test incident or official advisory replay.
- Show source-aware verification state and affected area.
- Demonstrate neutral notice drafting and approval.
- Show 112 call action and cached safety guidance.

## 17. Rollout plan

### Phase 0 — Hackathon demo

Implement a small geography, one CAP/replay connector, a sample weather/AQI connector, the user/admin dashboards, report workflow, agent task loop, approval, map, PWA cache and one notification channel.

### Phase 1 — Controlled pilot

Pilot with a consenting campus, ward or community partner. Validate data freshness, staff ownership, language quality, accessibility, false report handling, notification fatigue and operational escalation.

### Phase 2 — Authorized local integrations

Add formal authority onboarding, verified resource inventories, provider credentials, approved messaging templates, incident escalation agreements and source health monitoring.

### Phase 3 — Multi-district expansion

Add additional states/languages/hazards, area-level administration, load-tested notification queues and documented service operations.

## 18. Open decisions and assumptions

These items were not specified in the brief or notes. The PRD uses the indicated recommendation for planning; confirm before production deployment.

| Open item | Planning assumption |
|---|---|
| Hackathon deadline, judging and submission rules | Obtain from organizers; not inferred here |
| Pilot geography | Delhi plus one North Maharashtra district for demo coverage |
| Initial languages | English, Hindi and Marathi |
| Public alert approval | Official source alerts are relayed with provenance; local generated high-impact notices require authorized human approval |
| Team size and skills | Small student team; one full-stack path with Python ingestion worker |
| Real-time data API access | Confirm credentials, terms and quotas; support labelled replay fixtures |
| SMS integration | Optional for prototype, requires provider setup and opt-in |
| Cell Broadcast integration | Not part of the app prototype; requires government/operator authorization |
| Fire service and police system integration | Link/call to official channels; no direct dispatch without formal integration |
| Location precision | Ask permission; default to locality-level display and minimize storage |
| AQI thresholds | Use official CPCB Indian AQI bands and identify station/time |
| Water resource dataset | Pilot partner/local verification required; groundwater data are contextual only |
| Protest/riot data | Use official advisories; do not infer event status from social media alone |

## 19. Source references

### Supplied materials

- SafeSOS hackathon deck provided by the user, three slides. Its challenge describes environmental and everyday/emergency risks, a web-based Agentic AI solution and human oversight.
- Two handwritten requirement images provided by the user. They list modules, stakeholders, dashboards, daily monitoring, map access, human review and alerts.

### Official public sources

- PIB, nationwide Cell Broadcast testing, 29 April 2026: https://www.pib.gov.in/PressReleasePage.aspx?PRID=2256706&reg=3&lang=1
- PIB, Cell Broadcast launch, 2 May 2026: https://www.pib.gov.in/PressReleasePage.aspx?PRID=2257499
- NDMA SACHET overview: https://sachet.ndma.gov.in/About
- NDMA SACHET CAP feed and guide: https://sachet.ndma.gov.in/CapFeed
- SACHET CAP XML interpretation guide: https://sachet.ndma.gov.in/docs/CAP_XML_Structure_and_Interpretation_Guide.pdf
- SACHET Do's and Don'ts: https://sachet.ndma.gov.in/DosDont
- IMD API reference: https://api.imd.gov.in/public/api_reference.html
- IMD district nowcast: https://mausam.imd.gov.in/responsive/districtWiseNowcastGIS.php
- IMD district heatwave warning: https://mausam.imd.gov.in/responsive/districtWiseHeatwaveWarnings.php
- CPCB National AQI: https://cpcb.nic.in/displaypdf.php?id=bmF0aW9uYWwtYWlyLXF1YWxpdHktaW5kZXgvQWJvdXRfQVFJLnBkZg%3D%3D
- Maharashtra GSDA National Hydrology Project: https://gsda.maharashtra.gov.in/en-national-hydrology-project-2/
- Ministry of Home Affairs ERSS 112: https://www.mha.gov.in/index.php/nirbhayaerss-section
- Delhi Traffic Police traffic advisories: https://traffic.delhipolice.gov.in/en/traffic-diversions
- NDMA state help desk: https://sachet.ndma.gov.in/HelpDesk
- MDN PWA offline and background operation reference: https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Offline_and_background_operation

## 20. Final product statement

SafeSOS helps people understand risks near them, get practical guidance, find verified local resources and report changing conditions. Its AI agents monitor approved information and coordinate verification tasks. Human administrators retain control over consequential public updates. The service supports daily safety and emergencies across environmental hazards, fires and public safety disruptions, with clear source attribution, timestamps, multilingual access and offline viewing of previously saved guidance.
