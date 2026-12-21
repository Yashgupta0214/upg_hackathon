# SafeSOS Product Requirements Document

**Version:** 1.2
**Status:** Hackathon product specification
**Product:** SafeSOS — Hyperlocal Emergency and Everyday Safety

## Purpose

This is the main index for SafeSOS product documentation. The complete PRD is organized into focused Markdown files so the team can work on different areas in parallel. Requirements from the hackathon deck and handwritten notes, the requested fire and public-safety coverage, proposed APIs, database schema, workflows, acceptance criteria, assumptions and references are retained in the linked documents.

## Documentation

| Document | Contents |
|---|---|
| Product overview and scope | [`docs/safesos/01-product-overview-and-scope.md`](docs/safesos/01-product-overview-and-scope.md) |
| Functional requirements | [`docs/safesos/02-functional-requirements.md`](docs/safesos/02-functional-requirements.md) |
| End-to-end workflows | [`docs/safesos/03-end-to-end-workflows.md`](docs/safesos/03-end-to-end-workflows.md) |
| APIs and integrations | [`docs/safesos/04-apis-and-integrations.md`](docs/safesos/04-apis-and-integrations.md) |
| Database schema | [`docs/safesos/05-database-schema.md`](docs/safesos/05-database-schema.md) |
| Architecture and quality requirements | [`docs/safesos/06-architecture-and-quality.md`](docs/safesos/06-architecture-and-quality.md) |
| Safety, user experience and acceptance | [`docs/safesos/07-safety-ux-and-acceptance.md`](docs/safesos/07-safety-ux-and-acceptance.md) |
| Prototype, rollout and references | [`docs/safesos/08-prototype-rollout-and-references.md`](docs/safesos/08-prototype-rollout-and-references.md) |
| Four-person team plan | [`docs/safesos/09-team-plan.md`](docs/safesos/09-team-plan.md) |
| Versioned stack, cross-platform setup and Railway | [`docs/safesos/10-development-and-railway.md`](docs/safesos/10-development-and-railway.md) |

## Four-person work split

| Person | Ownership | Main deliverables |
|---|---|---|
| Person 1 — Web experience | Resident dashboard, map/list, report form, alert details, language/accessibility and PWA offline screens | Responsive Next.js UI, user flows and offline cache/queue |
| Person 2 — Backend and database | Next.js Route Handlers, PostgreSQL/PostGIS schema, authentication/roles, REST APIs and audit events | Database migrations, API endpoints, permissions and seed/demo data |
| Person 3 — Agent and coordination | Agent tools, grounded chatbot, report review, verification tasks, approval workflow and safety guidance retrieval | Agent workflow, human review screens/API contract, action/audit logging |
| Person 4 — Data integrations and delivery | SACHET/IMD/CPCB source adapters or labelled fixtures, scheduled Node worker, notification channels, Railway deployment and integration QA | Data connector worker, source health, push/SMS demo setup and end-to-end scenario validation |

Names are placeholders because the team members' names were not provided. Full assignments, file ownership, integration handoffs and acceptance criteria are in [`docs/safesos/09-team-plan.md`](docs/safesos/09-team-plan.md).

## Scope notes

- The hackathon brief requires a web-based Agentic AI solution for hyperlocal daily and emergency risks, with people retaining control over critical decisions.
- The product covers the risks named in the brief, plus fire and public-gathering safety requested by the user.
- Live API access, credentials, quotas, data reuse terms and authority integrations must be confirmed. Replay fixtures are acceptable for the demo when clearly labelled.
- The implementation baseline is a shared, pinned Node.js/TypeScript stack hosted on Railway. The current team split is three Windows developers and one macOS developer; all four can own any workstream and use the same project commands, contracts and fixtures.
- SafeSOS can show cached information offline. A new notification cannot be delivered by the application to a completely disconnected device. SMS requires cellular SMS service and a configured provider. Government Cell Broadcast is a separate authorized system.
- Organizer rules such as judging criteria, deadline, team size and required submission format were not present in the supplied materials.

## Sources

See the references section in [`docs/safesos/08-prototype-rollout-and-references.md`](docs/safesos/08-prototype-rollout-and-references.md). Source requirements are drawn from the supplied SafeSOS hackathon deck and handwritten notes. Proposed features and implementation choices are identified in the detailed documents.
