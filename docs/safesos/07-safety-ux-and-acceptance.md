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
