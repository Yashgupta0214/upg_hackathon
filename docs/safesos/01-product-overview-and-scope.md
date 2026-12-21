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
