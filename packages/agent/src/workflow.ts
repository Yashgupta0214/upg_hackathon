import type {
  AgentRepository,
  ActorRole,
  AlertForSummary,
  AlertSummary,
  Clock,
  NoticeDraft,
  NoticeRecord,
  VerificationTaskProposal,
} from "./types.js";
import { summarizeOfficialAlert } from "./alert-summary.js";

const APPROVER_ROLES = new Set<ActorRole>(["coordinator", "admin", "authority"]);

export class SafetyWorkflowAgent {
  constructor(
    private readonly repository: AgentRepository,
    private readonly clock: Clock = { now: () => new Date() },
  ) {}

  summarizeAlert(alert: AlertForSummary): AlertSummary {
    return summarizeOfficialAlert(alert);
  }

  async proposeVerificationTask(input: {
    proposal: VerificationTaskProposal;
    actorId: string;
  }): Promise<{ id: string }> {
    if (!input.proposal.assignee.isActive) {
      throw new Error("Cannot assign a verification task to an inactive user.");
    }
    if (!input.proposal.prompt.trim() || !input.proposal.title.trim()) {
      throw new Error("A verification task needs a clear title and prompt.");
    }

    return this.repository.createVerificationTask(input.proposal, {
      actorId: input.actorId,
      actorRole: "agent",
      action: "verification_task_proposed",
      entityType: "verification_task",
      occurredAt: this.clock.now().toISOString(),
      reason: "AI proposed a human check; the assignee must provide the verification result.",
      metadata: { evidenceIds: input.proposal.evidenceIds },
    });
  }

  async createNoticeDraft(input: {
    draft: NoticeDraft;
    actorId: string;
  }): Promise<NoticeRecord> {
    if (!input.draft.title.trim() || !input.draft.body.trim()) {
      throw new Error("A notice draft needs a title and body.");
    }
    if (input.draft.sourceEvidenceIds.length === 0) {
      throw new Error("A notice draft must reference at least one evidence item.");
    }
    if (!input.draft.targetArea.trim()) {
      throw new Error("A notice draft needs a defined target area.");
    }

    return this.repository.createNotice(
      { ...input.draft, createdBy: input.actorId },
      {
        actorId: input.actorId,
        actorRole: "agent",
        action: "notice_draft_created",
        entityType: "notice",
        occurredAt: this.clock.now().toISOString(),
        reason: "AI-created notices require human review before publication.",
        metadata: { sourceEvidenceIds: input.draft.sourceEvidenceIds },
      },
    );
  }

  async submitForApproval(input: {
    noticeId: string;
    actorId: string;
    actorRole: ActorRole;
  }): Promise<NoticeRecord> {
    if (!APPROVER_ROLES.has(input.actorRole)) {
      throw new Error("Only an authorized coordinator, administrator, or authority can submit a notice for approval.");
    }
    return this.repository.transitionNotice({
      noticeId: input.noticeId,
      expectedStatus: "draft",
      nextStatus: "pending_approval",
      actorId: input.actorId,
      actorRole: input.actorRole,
      occurredAt: this.clock.now().toISOString(),
    });
  }

  async approveNotice(input: {
    noticeId: string;
    actorId: string;
    actorRole: ActorRole;
    reason: string;
  }): Promise<NoticeRecord> {
    if (!APPROVER_ROLES.has(input.actorRole)) {
      throw new Error("Only an authorized coordinator, administrator, or authority can approve a notice.");
    }
    if (!input.reason.trim()) {
      throw new Error("A human approval reason is required for the audit record.");
    }

    return this.repository.transitionNotice({
      noticeId: input.noticeId,
      expectedStatus: "pending_approval",
      nextStatus: "approved",
      actorId: input.actorId,
      actorRole: input.actorRole,
      occurredAt: this.clock.now().toISOString(),
      reason: input.reason.trim(),
    });
  }

  async queueApprovedNotice(input: {
    noticeId: string;
    actorId: string;
    actorRole: ActorRole;
  }): Promise<NoticeRecord> {
    if (!APPROVER_ROLES.has(input.actorRole) && input.actorRole !== "system") {
      throw new Error("Only the authorized delivery service or an authorized operator can queue a notice.");
    }

    return this.repository.transitionNotice({
      noticeId: input.noticeId,
      expectedStatus: "approved",
      nextStatus: "queued",
      actorId: input.actorId,
      actorRole: input.actorRole,
      occurredAt: this.clock.now().toISOString(),
      reason: "Queued for delivery after an authorized human approval.",
    });
  }

  async markNoticePublished(input: { noticeId: string; actorId: string }): Promise<NoticeRecord> {
    return this.repository.transitionNotice({
      noticeId: input.noticeId,
      expectedStatus: "queued",
      nextStatus: "published",
      actorId: input.actorId,
      actorRole: "system",
      occurredAt: this.clock.now().toISOString(),
      reason: "Delivery adapter confirmed publication.",
    });
  }
}
