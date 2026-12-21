import type {
  ActorRole,
  AuditEvent,
  VerificationTaskRecord,
  VerificationTaskResponse,
  VerificationTaskStatus,
} from "./types.js";

const COORDINATOR_ROLES = new Set<ActorRole>(["coordinator", "admin", "authority"]);

const ALLOWED_TRANSITIONS: Record<VerificationTaskStatus, readonly VerificationTaskStatus[]> = {
  open: ["accepted", "cancelled", "expired"],
  accepted: ["submitted", "cancelled", "expired"],
  submitted: ["reviewed"],
  reviewed: [],
  cancelled: [],
  expired: [],
};

export interface VerificationTaskTransitionCommand {
  nextStatus: VerificationTaskStatus;
  actorId: string;
  actorRole: ActorRole;
  occurredAt: string;
  response?: VerificationTaskResponse;
  reason?: string;
}

export interface VerificationTaskTransitionResult {
  task: VerificationTaskRecord;
  auditEvent: AuditEvent;
}

/**
 * Pure task policy for use inside an authenticated backend transaction.
 * Reported evidence is recorded as a response and never marks an incident
 * verified by itself; a coordinator explicitly reviews the submitted result.
 */
export function applyVerificationTaskTransition(
  current: VerificationTaskRecord,
  command: VerificationTaskTransitionCommand,
): VerificationTaskTransitionResult {
  if (!ALLOWED_TRANSITIONS[current.status].includes(command.nextStatus)) {
    throw new Error(`Invalid verification task transition: ${current.status} -> ${command.nextStatus}.`);
  }

  if (command.nextStatus === "accepted" || command.nextStatus === "submitted") {
    if (command.actorId !== current.assignee.userId || command.actorRole !== current.assignee.role) {
      throw new Error("Only the assigned human verifier can accept or submit this task.");
    }
    if (!current.assignee.isActive) throw new Error("An inactive verifier cannot accept or submit a task.");
  }
  if (command.nextStatus === "submitted") {
    if (!command.response?.outcome.trim()) throw new Error("A verification outcome is required.");
    if (!Number.isFinite(Date.parse(command.response.observedAt))) {
      throw new Error("A valid observation time is required.");
    }
  }
  if (command.nextStatus === "reviewed") {
    if (!COORDINATOR_ROLES.has(command.actorRole)) {
      throw new Error("Only an authorized coordinator, administrator, or authority can review a verification result.");
    }
    if (!command.reason?.trim()) throw new Error("A review decision and reason are required.");
    if (!current.response) throw new Error("A task must have a submitted verification result before review.");
  }
  if (command.nextStatus === "cancelled" && !COORDINATOR_ROLES.has(command.actorRole)) {
    throw new Error("Only an authorized coordinator, administrator, or authority can cancel a task.");
  }
  if (command.nextStatus === "expired" && command.actorRole !== "system") {
    throw new Error("Only the system can expire a task.");
  }

  const task: VerificationTaskRecord = {
    ...current,
    status: command.nextStatus,
    ...(command.nextStatus === "submitted" && command.response
      ? { response: { ...command.response, evidenceIds: command.response.evidenceIds ? [...command.response.evidenceIds] : undefined }, submittedAt: command.occurredAt }
      : {}),
    ...(command.nextStatus === "reviewed"
      ? { reviewedBy: command.actorId, reviewedAt: command.occurredAt }
      : {}),
  };
  const auditEvent: AuditEvent = {
    actorId: command.actorId,
    actorRole: command.actorRole,
    action: `verification_task_${command.nextStatus}`,
    entityType: "verification_task",
    entityId: task.id,
    occurredAt: command.occurredAt,
    ...(command.reason?.trim() ? { reason: command.reason.trim() } : {}),
  };

  return { task, auditEvent };
}
