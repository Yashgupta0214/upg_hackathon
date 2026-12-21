import type {
  AgentRepository,
  AgentRunFinish,
  AgentRunStart,
  ActorRole,
  AlertForSummary,
  AlertSummary,
  Clock,
  NoticeDraft,
  NoticeRecord,
  VerificationTaskProposal,
  VerificationTaskRecord,
  VerificationTaskStatus,
  VerificationTaskResponse,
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

  startAgentRun(input: AgentRunStart): Promise<{ id: string }> {
    return this.repository.startAgentRun(input);
  }

  finishAgentRun(input: AgentRunFinish): Promise<void> {
    return this.repository.finishAgentRun(input);
  }

  async proposeVerificationTask(input: {
    proposal: VerificationTaskProposal;
    actorId: string;
    actionKey?: string;
  }): Promise<{ id: string }> {
    if (!input.proposal.assignee.isActive) {
      throw new Error("Cannot assign a verification task to an inactive user.");
    }
    if (!input.proposal.prompt.trim() || !input.proposal.taskType.trim()) {
      throw new Error("A verification task needs a type and prompt.");
    }

    return this.repository.createVerificationTask(input.proposal, {
      actorId: input.actorId,
      actorRole: "agent",
      action: "verification_task_proposed",
      entityType: "verification_task",
      occurredAt: this.clock.now().toISOString(),
      ...(input.actionKey ? { requestId: input.actionKey } : {}),
      reason: "AI proposed a human check; the assignee must provide the verification result.",
      metadata: { evidenceIds: input.proposal.evidenceIds },
    });
  }

  transitionVerificationTask(input: {
    taskId: string;
    expectedStatus: VerificationTaskStatus;
    nextStatus: VerificationTaskStatus;
    actorId: string;
    actorRole: ActorRole;
    response?: VerificationTaskResponse;
    reason?: string;
  }): Promise<VerificationTaskRecord> {
    return this.repository.transitionVerificationTask({
      ...input,
      occurredAt: this.clock.now().toISOString(),
    });
  }

  async createNoticeDraft(input: {
    draft: NoticeDraft;
    actorId: string;
    actionKey?: string;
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
    if (
      input.draft.targetGeometry.type !== "MultiPolygon" ||
      input.draft.targetGeometry.coordinates.length === 0
    ) {
      throw new Error("A notice draft needs a trusted target-area boundary from the backend.");
    }

    return this.repository.createNotice(
      { ...input.draft, createdBy: input.actorId },
      {
        actorId: input.actorId,
        actorRole: "agent",
        action: "notice_draft_created",
        entityType: "notice",
        occurredAt: this.clock.now().toISOString(),
        ...(input.actionKey ? { requestId: input.actionKey } : {}),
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
