# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Delegated: Next.js App Router, TypeScript, Tailwind CSS, and shadcn/ui, as approved for this frontend.

## Users

Residents and commuters in Delhi and North Maharashtra who need to understand nearby risks and take a practical next step. Coordinators and local verifiers review reports and check changing conditions.

## Product Purpose

SafeSOS brings local safety information, official warnings, practical guidance, nearby resources, and community reports into one place. Success means people can see what is relevant to their area, when it was last updated, and what they can do next.

## Positioning

SafeSOS combines source-attributed public information with human-verified local updates and AI-assisted follow-up. The AI can summarize and prepare verification work; authorized people retain control of consequential public notices.

## Operating Context

People may use SafeSOS on a phone, in a hurry, and on a weak connection. The interface must support both map and readable list views, show stale or simulated information clearly, and retain useful cached guidance when offline.

## Capabilities and Constraints

- Planned hazard coverage includes heat, floods, air quality, water scarcity, severe weather, fire, and public-safety or traffic disruptions.
- Residents can report a local condition; reports begin unverified and can be linked to a canonical incident.
- Official alerts retain their source, affected area, issue time, and expiry.
- AI may summarize evidence, suggest a human verification task, and draft a notice. Local high-impact notices require authorized human approval.
- SafeSOS informs and coordinates. It does not dispatch emergency services or replace official instructions.
- This first UI uses synthetic demonstration data. It must be labelled as demo or replay data and must not imply a live connection to authorities or sensors.
- Real data access, source terms, credentials, operational partners, and production notification delivery remain open decisions in the PRD.

## Brand Commitments

Use the SafeSOS name. Keep source, time, verification, and uncertainty visible in safety content. Initial documented languages are English, Hindi, and Marathi; this frontend pass is English-only.

## Evidence on Hand

Product requirements and workflows are documented in `docs/safesos/`. The dashboard fixtures in `web/src/lib/demo-data.ts` are synthetic and are not evidence of current conditions.

## Product Principles

- Show where information came from and how fresh it is.
- Separate official guidance, verified local facts, unverified reports, and simulated data.
- Give people useful next steps without claiming that the app can dispatch help.
- Make list views and text guidance usable without a map.
- Preserve human approval for consequential local notices.

## Accessibility & Inclusion

Use semantic controls, visible keyboard focus, readable contrast, responsive layouts, and text alternatives for map-oriented information. Avoid relying on color alone for hazard or verification state.
