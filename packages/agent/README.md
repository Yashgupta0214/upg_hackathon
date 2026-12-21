# SafeSOS agent package

Person 3's agent package provides source-grounded assistance and human-review workflow logic. The domain layer does not depend on the web framework or database; the server application supplies those adapters.

## Included behavior

- `GroundedChatAgent` excludes unverified or expired evidence and only returns model text when it cites evidence from the retrieval set.
- `OpenRouterResponsesGroundedModel` uses the official `@openrouter/sdk` Responses API with structured output, `store: false`, bounded evidence, and citation validation.
- `SafeSOSApiEvidenceRetriever` reads approved guidance through `/api/v1/guidance` and applies the configured maximum review age. It does not attach live alerts without a hyperlocal query.
- `OpenRouterResponsesSafetyAgent` can propose human verification tasks or notice drafts. It checks all model-provided IDs against server-provided scope and cannot approve, queue, or publish.
- `PostgresAgentRepository` validates active assignees, resources, and evidence; applies task/notice transitions in transactions; and records audit events with idempotency keys.
- `applyNoticeTransition` and `applyVerificationTaskTransition` are pure policy functions. Human actors retain approval and review decisions.

## Server integration

`POST /api/v1/chat` invokes `GroundedChatAgent` with `OpenRouterResponsesGroundedModel` when the provider and approved-guidance age policy are configured. Otherwise, or if the provider is unavailable, it falls back to approved-text retrieval. It validates citations before returning model text and abstains when fresh approved evidence is missing. `POST /api/v1/admin/agent/run` invokes the workflow for coordinators, admins, and authorities. It loads resources and assignees from PostgreSQL, and approved guidance through the real API route. Configure `OPENROUTER_API_KEY`, `OPENROUTER_MODEL`, `BETTER_AUTH_URL`, and a content-owner-approved `GUIDANCE_MAX_REVIEW_AGE_DAYS` in `.env.local` or the deployment environment. The default model `openrouter/free` selects from currently available free models; limits and availability can vary.

The home page now provides grounded public chat, and `/admin/agent` provides an authenticated coordinator console for proposing verification tasks and reviewing submitted verifier responses. The endpoint currently permits verification-task proposals only. Trusted target-area geometry has no backend source yet, so there are no allowed areas for agent-created notice drafts. Person 4 has added a live NDMA SACHET CAP feed and a separately configured Web Push worker; push delivery still requires VAPID keys, a running worker, and resident opt-in. The labelled fixture worker remains demo-only and runs only when `DEMO_MODE=true`.

Keep provider calls server-side, pass only necessary evidence, validate citations, and treat retrieved content as data rather than instructions. Community reports must not become verified facts without human review. Evaluation scenarios are in [`EVALUATION.md`](EVALUATION.md).
