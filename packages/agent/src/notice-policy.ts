import type { ActorRole, AuditEvent, NoticeRecord, NoticeStatus } from "./types.js";

const APPROVER_ROLES = new Set<ActorRole>(["coordinator", "admin", "authority"]);

const ALLOWED_TRANSITIONS: Record<NoticeStatus, readonly NoticeStatus[]> = {
  draft: ["pending_approval", "cancelled"],
  pending_approval: ["approved", "rejected", "cancelled"],
  approved: ["queued", "cancelled", "expired"],
  queued: ["published", "cancelled", "expired"],
  published: ["cancelled", "expired"],
  rejected: [],
  cancelled: [],
  expired: [],
};

export interface NoticeTransitionCommand {
  nextStatus: NoticeStatus;
  actorId: string;
  actorRole: ActorRole;
  occurredAt: string;
  reason?: string;
}

export interface NoticeTransitionResult {
  notice: NoticeRecord;
  auditEvent: AuditEvent;
}

/**
 * Pure notice policy for use by the backend transaction that performs a state
 * transition. It does not persist anything or authenticate the caller.
 */
export function applyNoticeTransition(
  current: NoticeRecord,
  command: NoticeTransitionCommand,
): NoticeTransitionResult {
  if (!ALLOWED_TRANSITIONS[current.status].includes(command.nextStatus)) {
    throw new Error(`Invalid notice transition: ${current.status} -> ${command.nextStatus}.`);
  }

  if (command.nextStatus === "pending_approval" || command.nextStatus === "approved" || command.nextStatus === "rejected") {
    requireApprover(command.actorRole, command.nextStatus);
  }
  if (command.nextStatus === "approved" && !command.reason?.trim()) {
    throw new Error("A human approval reason is required.");
  }
  if (command.nextStatus === "cancelled") {
    requireApprover(command.actorRole, "cancel a notice");
  }
  if (command.nextStatus === "expired" && command.actorRole !== "system") {
    throw new Error("Only the system can expire a notice.");
  }
  if (command.nextStatus === "queued") {
    if (!APPROVER_ROLES.has(command.actorRole) && command.actorRole !== "system") {
      throw new Error("Only an authorized operator or delivery service can queue a notice.");
    }
    if (!current.approvedBy || !current.approvedAt) {
      throw new Error("A notice cannot be queued without a recorded human approval.");
    }
  }
  if (command.nextStatus === "published") {
    if (command.actorRole !== "system") {
      throw new Error("Only the delivery adapter can mark a queued notice as published.");
    }
    if (!current.approvedBy || !current.approvedAt) {
      throw new Error("A notice cannot be published without a recorded human approval.");
    }
  }
  if (command.nextStatus === "queued" || command.nextStatus === "published") {
    if (current.isTest) throw new Error("Test notices cannot enter delivery or publication states.");
    if (current.expiresAt) {
      const expiry = Date.parse(current.expiresAt);
      const transitionTime = Date.parse(command.occurredAt);
      if (!Number.isFinite(expiry) || !Number.isFinite(transitionTime) || expiry <= transitionTime) {
        throw new Error("Expired or invalidly dated notices cannot enter delivery or publication states.");
      }
    }
  }

  const notice: NoticeRecord = {
    ...current,
    status: command.nextStatus,
    ...(command.nextStatus === "approved"
      ? { approvedBy: command.actorId, approvedAt: command.occurredAt }
      : {}),
    ...(command.nextStatus === "published" ? { publishedAt: command.occurredAt } : {}),
  };
  const auditEvent: AuditEvent = {
    actorId: command.actorId,
    actorRole: command.actorRole,
    action: `notice_${command.nextStatus}`,
    entityType: "notice",
    entityId: notice.id,
    occurredAt: command.occurredAt,
    ...(command.reason?.trim() ? { reason: command.reason.trim() } : {}),
  };

  return { notice, auditEvent };
}

function requireApprover(actorRole: ActorRole, action: string): void {
  if (!APPROVER_ROLES.has(actorRole)) {
    throw new Error(`Only an authorized coordinator, administrator, or authority can ${action}.`);
  }
}
