# SafeSOS agent package

This package contains the Person 3 domain, model, evidence-retrieval, and persistence components for source-grounded assistance and human review workflows. It does not depend on a specific web framework; the application supplies authenticated server-side adapters and configuration.

## Included behavior

- `GroundedChatAgent` retrieves evidence, excludes unverified or expired records, and returns model text only when it cites evidence from that retrieval set.
- `OpenAIResponsesGroundedModel` is the server-side Responses API adapter. It uses structured output, `store: false`, bounded evidence, and citation IDs that `GroundedChatAgent` checks again.
- `SafeSOSApiEvidenceRetriever` reads approved guidance from `/api/v1/guidance` and applies a caller-configured freshness limit. Active alerts are not included until a hyperlocal alert query is available.
- `summarizeOfficialAlert` preserves the issuer's headline, instructions, severity, timing, affected area, status, and source link without asking a model to reinterpret them.
- `findReviewSignals` identifies stale resources and conflicting availability reports. These are review signals, not public incident declarations.
- `OpenAIResponsesSafetyAgent` exposes restricted tools to propose verification tasks and draft notices. It validates model-provided IDs against server-supplied scope, records run start/finish, and has no publish/send tool.
- `WorkflowToolHost` connects those provider calls to `SafetyWorkflowAgent`.
- `PostgresAgentRepository` validates active assignees/resources and evidence records, applies notice/task policy transitions in transactions, writes audit records, and uses tool-call IDs for idempotency.
- `applyNoticeTransition` and `applyVerificationTaskTransition` are pure policy functions. Only authorized humans approve notices or review verification results; the agent cannot publish notices.

## Server integration contract

Instantiate `OpenAIResponsesGroundedModel` and `OpenAIResponsesSafetyAgent` only on the server, using `OPENAI_API_KEY` and the configured model. Pass the application database pool to `PostgresAgentRepository`. `SafeSOSApiEvidenceRetriever` needs the backend guidance route and a content-owner-approved maximum review age. Supply trusted target-area geometry to the agent; the model must choose only from the server-provided area IDs.

`POST /api/v1/admin/agent/run` invokes the workflow for coordinators, admins, and authorities. Configure `OPENAI_API_KEY`, `OPENAI_MODEL`, `BETTER_AUTH_URL`, and `GUIDANCE_MAX_REVIEW_AGE_DAYS`. The endpoint reads approved guidance from `/api/v1/guidance` and loads active resources and assignees from PostgreSQL. The endpoint supports verification task proposals. Notice drafting requires trusted target-area geometry from a backend source. Tool `actionKey` values are persisted as idempotency request IDs.

The merged backend exposes notice draft, submit, approve, reject, queue, and delivery-confirmation actions, along with verifier accept/submit and coordinator review/cancel actions. Application adapters must connect these APIs and repositories to authenticated UI flows. Notice and task transitions compare current state, apply policy, and append audit events in the database transaction. Backend routes independently enforce roles, evidence visibility, expiry, and test-message rules.

The model is an untrusted text generator. Keep provider calls server-side, pass only the minimum evidence needed, validate citations, and treat retrieved text as data rather than instructions. Community reports must not become verified facts without human review. Evaluation scenarios are in [`EVALUATION.md`](EVALUATION.md).

This package does not include the resident or coordinator review UI, live source ingestion, provider-backed notification delivery, or production credentials and deployment configuration.
