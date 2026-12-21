# SafeSOS agent package

This package contains the Person 3 domain layer for source-grounded assistance and human review workflows. It has no runtime dependency on a specific model provider, database, or web framework; adapters are supplied by the application.

## Included behavior

- `GroundedChatAgent` retrieves evidence, excludes unverified or expired records, and only returns model text when it cites evidence from that retrieval set.
- `OpenRouterResponsesGroundedModel` uses the official `@openrouter/sdk` Responses API with structured output, `store: false`, bounded evidence, and citation IDs checked again by `GroundedChatAgent`.
- `SafeSOSApiEvidenceRetriever` reads only approved guidance from the real SafeSOS `/api/v1/guidance` route and applies a caller-configured review-age limit. It does not use active alerts until the backend supplies a hyperlocal alert query.
- `summarizeOfficialAlert` preserves the issuer's headline, instructions, severity, timing, affected area, status, and source link without asking a model to reinterpret them.
- `findReviewSignals` identifies resources past their verification interval and conflicting recent availability reports. These are review signals, not public incident declarations.
- `SafetyWorkflowAgent` proposes checks for active human assignees, creates evidence-linked notice drafts, and enforces the notice transition `draft -> pending_approval -> approved -> queued -> published`.
- Only coordinator, admin, or authority roles can approve; queuing requires prior approval, and only a delivery adapter records publication.
- `applyNoticeTransition` is a pure policy function for backend transactions. It checks the transition graph, actor role, prior approval, and audit details without pretending to persist state.
- `applyVerificationTaskTransition` is a pure task state policy. The assigned verifier records an observation; a coordinator reviews it before the result can affect public information.
- `OpenRouterResponsesSafetyAgent` uses the official `@openrouter/sdk` Responses API and exposes two restricted function tools: create a verification task proposal and create a notice draft. It validates all model-provided IDs against the server-supplied scope, records run start/finish through the repository adapter, and has no publish/send tool.
- `WorkflowToolHost` connects those provider tool calls to `SafetyWorkflowAgent`; the supplied `AgentRepository` remains the required real persistence adapter.
- `PostgresAgentRepository` implements the task, notice, run, and audit persistence contract against the PostgreSQL/PostGIS schema. It validates active assignees/resources and evidence records, applies state policies within transactions, and uses tool-call IDs for idempotent writes.

## Integration contract

The merged application supplies the PostgreSQL/PostGIS schema, approved-guidance route, and authenticated human review routes. `POST /api/v1/admin/agent/run` invokes the workflow for coordinators, admins, and authorities. Configure `OPENROUTER_API_KEY`, `OPENROUTER_MODEL`, `BETTER_AUTH_URL`, and a content-owner-approved `GUIDANCE_MAX_REVIEW_AGE_DAYS` in `.env.local` or the deployment environment. The default `openrouter/free` model routes requests to available free models; free model availability and limits vary. The endpoint loads active resources and assignees from PostgreSQL and reads evidence through the real `/api/v1/guidance` route. It currently allows verification task proposals only: trusted target-area geometry has no backend source yet, so it supplies no areas and cannot create notice drafts. Provider tool `actionKey` values are persisted as idempotency request IDs.

The model is an untrusted text generator. Keep provider calls server-side, pass only the minimum evidence needed, validate all returned citations, and treat retrieved text as data rather than executable instructions. Community reports must not be promoted to verified facts by the agent. Manual acceptance scenarios are in [`EVALUATION.md`](EVALUATION.md).

This domain package intentionally has no direct database or route-handler dependency. The application still needs configured provider credentials and an approved guidance freshness interval. Trusted target-area geometry must be added before agent-created notice drafts can be enabled. The backend exposes human task and notice review routes; proposals still require human action before public information changes. The application must validate evidence ownership and citations and must not promote community reports to verified facts without human review.
