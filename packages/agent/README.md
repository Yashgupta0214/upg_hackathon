# SafeSOS agent package

This package contains the Person 3 domain layer for source-grounded assistance and human review workflows. It has no runtime dependency on a specific model provider, database, or web framework; adapters are supplied by the application.

## Included behavior

- `GroundedChatAgent` retrieves evidence, excludes unverified or expired records, and only returns model text when it cites evidence from that retrieval set.
- `summarizeOfficialAlert` preserves the issuer's headline, instructions, severity, timing, affected area, status, and source link without asking a model to reinterpret them.
- `findReviewSignals` identifies resources past their verification interval and conflicting recent availability reports. These are review signals, not public incident declarations.
- `SafetyWorkflowAgent` proposes checks for active human assignees, creates evidence-linked notice drafts, and enforces the notice transition `draft -> pending_approval -> approved -> queued -> published`.
- Only coordinator, admin, or authority roles can approve; queuing requires prior approval, and only a delivery adapter records publication.
- `applyNoticeTransition` is a pure policy function for backend transactions. It checks the transition graph, actor role, prior approval, and audit details without pretending to persist state.
- `applyVerificationTaskTransition` is a pure task state policy. The assigned verifier records an observation; a coordinator reviews it before the result can affect public information.

## Integration contract

Implement `EvidenceRetriever` to search official, verified, and approved guidance records. The application must supply the real model provider and an `AgentRepository` backed by database transactions. In particular, `transitionNotice` must atomically compare the current status, apply the policy from `applyNoticeTransition`, and append the audit event. The backend must independently enforce authentication, role authorization, evidence ownership/visibility, expiry, and test-message handling. The backend API now exposes the matching notice submit/approve/reject/queue lifecycle and verifier accept/submit/coordinator-review lifecycle; adapters still need to map those operations to this package's interfaces.

The model is an untrusted text generator. Keep provider calls server-side, pass only the minimum evidence needed, validate all returned citations, and treat retrieved text as data rather than executable instructions. Community reports must not be promoted to verified facts by the agent.

This domain package intentionally has no direct database, route-handler, or model-provider dependency. The application layer supplies authenticated adapters; it must validate evidence ownership and citations and must not promote community reports to verified facts without a human review.
