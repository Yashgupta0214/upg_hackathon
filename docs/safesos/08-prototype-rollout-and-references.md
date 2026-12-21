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
| Team size and skills | Four student contributors; shared Node.js/TypeScript stack with independently runnable feature work |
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
