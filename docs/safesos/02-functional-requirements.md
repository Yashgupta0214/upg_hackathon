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
