# SafeSOS agent package

This package contains the Person 3 domain layer for source-grounded assistance and human review workflows. It has no runtime dependency on a specific model provider, database, or web framework; adapters are supplied by the application.

## Included behavior

- `GroundedChatAgent` retrieves evidence, excludes unverified or expired records, and only returns model text when it cites evidence from that retrieval set.
- `OpenAIResponsesGroundedModel` is the real server-side Responses API adapter. It uses structured output, `store: false`, bounded evidence, and citation IDs that are checked again by `GroundedChatAgent`.
- `SafeSOSApiEvidenceRetriever` reads only approved guidance from the real SafeSOS `/api/v1/guidance` route and applies a caller-configured review-age limit. It does not use active alerts until the backend supplies a hyperlocal alert query.
- `summarizeOfficialAlert` preserves the issuer's headline, instructions, severity, timing, affected area, status, and source link without asking a model to reinterpret them.
- `findReviewSignals` identifies resources past their verification interval and conflicting recent availability reports. These are review signals, not public incident declarations.
- `SafetyWorkflowAgent` proposes checks for active human assignees, creates evidence-linked notice drafts, and enforces the notice transition `draft -> pending_approval -> approved -> queued -> published`.
- Only coordinator, admin, or authority roles can approve; queuing requires prior approval, and only a delivery adapter records publication.
- `applyNoticeTransition` is a pure policy function for backend transactions. It checks the transition graph, actor role, prior approval, and audit details without pretending to persist state.
- `applyVerificationTaskTransition` is a pure task state policy. The assigned verifier records an observation; a coordinator reviews it before the result can affect public information.
- `OpenAIResponsesSafetyAgent` exposes two restricted function tools: create a verification task proposal and create a notice draft. It validates all model-provided IDs against the server-supplied scope, records run start/finish through the repository adapter, and has no publish/send tool.
- `WorkflowToolHost` connects those provider tool calls to `SafetyWorkflowAgent`; the supplied `AgentRepository` remains the required real persistence adapter.
- `PostgresAgentRepository` implements the task, notice, run, and audit persistence contract against the PostgreSQL/PostGIS schema. It validates active assignees/resources and evidence records, applies state policies within transactions, and uses tool-call IDs for idempotent writes.

## Integration contract

The web/API layer must instantiate `OpenAIResponsesGroundedModel` and `OpenAIResponsesSafetyAgent` only on the server using the configured `OPENAI_API_KEY` and model name. Pass the application database pool to `PostgresAgentRepository`. `SafeSOSApiEvidenceRetriever` needs the real `/api/v1/guidance` route and a content-owner-set maximum review age. Notice target areas must come from trusted backend geometry; the model chooses only among the provided area IDs. Notice and task transitions compare current status, apply the pure policy functions, and append audit events in database transactions. The backend route must independently enforce authentication and role authorization. Provider tool `actionKey` values are persisted as idempotency request IDs.

The model is an untrusted text generator. Keep provider calls server-side, pass only the minimum evidence needed, validate all returned citations, and treat retrieved text as data rather than executable instructions. Community reports must not be promoted to verified facts by the agent. Manual acceptance scenarios are in [`EVALUATION.md`](EVALUATION.md).

The current Person 3 branch does not yet contain the Person 2 backend base or Person 1 review UI. The backend branch has the schema and read-only guidance route this package targets, but it has no task/notice review routes. The app still needs to instantiate these classes server-side, add authenticated task/notice endpoints, wire the review UI, and set the real provider key/model and guidance freshness policy. This package does not provide mock substitutes for those integrations.
