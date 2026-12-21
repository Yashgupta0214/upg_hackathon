export type HazardType =
  | "heatwave"
  | "flood"
  | "air_quality"
  | "fire"
  | "water_shortage"
  | "traffic"
  | "public_safety"
  | "other";

export type ActorRole =
  | "resident"
  | "verifier"
  | "coordinator"
  | "admin"
  | "authority"
  | "agent"
  | "system";

export type EvidenceTrust = "official" | "verified" | "approved_guidance" | "unverified";

export interface SourceEvidence {
  id: string;
  title: string;
  excerpt: string;
  trust: EvidenceTrust;
  sourceName: string;
  sourceUrl?: string;
  issuedAt?: string;
  observedAt?: string;
  fetchedAt: string;
  validUntil?: string;
  isStale?: boolean;
  hazardType?: HazardType;
  locationLabel?: string;
}

export interface EvidenceCitation {
  evidenceId: string;
  sourceName: string;
  sourceUrl?: string;
  title: string;
  issuedAt?: string;
  observedAt?: string;
}

export interface AgentAnswer {
  text: string;
  citations: EvidenceCitation[];
  state: "grounded" | "insufficient_evidence";
  note?: string;
}

export interface ModelAnswerDraft {
  text: string;
  citedEvidenceIds: string[];
}

export interface GroundedModel {
  answer(input: {
    question: string;
    locale: string;
    instructions: string;
    evidence: Array<Pick<SourceEvidence, "id" | "title" | "excerpt" | "sourceName" | "issuedAt" | "observedAt">>;
  }): Promise<ModelAnswerDraft>;
}

export interface AlertForSummary {
  id: string;
  hazardType: HazardType;
  headline: string;
  description?: string;
  instruction?: string;
  issuer: string;
  sourceUrl?: string;
  severity?: string;
  urgency?: string;
  certainty?: string;
  issuedAt?: string;
  effectiveAt?: string;
  expiresAt?: string;
  affectedArea?: string;
  status: "active" | "updated" | "cancelled" | "expired" | "test" | "exercise";
}

export interface AlertSummary {
  alertId: string;
  headline: string;
  details?: string;
  instruction?: string;
  issuer: string;
  sourceUrl?: string;
  severity?: string;
  urgency?: string;
  certainty?: string;
  issuedAt?: string;
  effectiveAt?: string;
  expiresAt?: string;
  affectedArea?: string;
  status: AlertForSummary["status"];
  label: "official alert summary";
}

export interface ResourceForReview {
  id: string;
  name: string;
  type: string;
  availability: "available" | "unavailable" | "limited" | "unknown";
  lastVerifiedAt?: string;
  verificationIntervalMinutes: number;
}

export interface AvailabilityReportForReview {
  id: string;
  resourceId: string;
  proposedAvailability: "available" | "unavailable" | "limited";
  observedAt: string;
  verificationState: "unverified" | "under_review" | "verified" | "rejected";
}

export type ReviewSignal =
  | {
      kind: "resource_stale";
      resourceId: string;
      resourceName: string;
      reason: string;
      evidenceIds: string[];
    }
  | {
      kind: "resource_conflict";
      resourceId: string;
      resourceName: string;
      reason: string;
      evidenceIds: string[];
    };

export interface HumanAssignee {
  userId: string;
  displayName: string;
  role: "verifier" | "coordinator" | "admin" | "authority";
  isActive: boolean;
}

export interface VerificationTaskProposal {
  resourceId: string;
  assignee: HumanAssignee;
  taskType: string;
  prompt: string;
  evidenceIds: string[];
  dueAt?: string;
}

export interface GeoJsonMultiPolygon {
  type: "MultiPolygon";
  coordinates: number[][][][];
}

export interface AllowedTargetArea {
  id: string;
  label: string;
  geometry: GeoJsonMultiPolygon;
}

export type VerificationTaskStatus = "open" | "accepted" | "submitted" | "reviewed" | "cancelled" | "expired";

export interface VerificationTaskResponse {
  outcome: string;
  observedAt: string;
  note?: string;
  evidenceIds?: string[];
}

export interface VerificationTaskRecord extends VerificationTaskProposal {
  id: string;
  createdBy: string;
  createdAt: string;
  status: VerificationTaskStatus;
  response?: VerificationTaskResponse;
  submittedAt?: string;
  reviewedBy?: string;
  reviewedAt?: string;
}

export type NoticeStatus =
  | "draft"
  | "pending_approval"
  | "approved"
  | "queued"
  | "published"
  | "rejected"
  | "cancelled"
  | "expired";

export interface NoticeDraft {
  title: string;
  body: string;
  language: string;
  hazardType: HazardType;
  targetAreaId: string;
  targetArea: string;
  targetGeometry: GeoJsonMultiPolygon;
  expiresAt?: string;
  sourceEvidenceIds: string[];
  isTest: boolean;
}

export interface NoticeRecord extends NoticeDraft {
  id: string;
  status: NoticeStatus;
  createdBy: string;
  approvedBy?: string;
  approvedAt?: string;
  publishedAt?: string;
}

export interface AuditEvent {
  actorId: string;
  actorRole: ActorRole;
  action: string;
  entityType: "notice" | "verification_task" | "agent_answer";
  entityId: string;
  reason?: string;
  occurredAt: string;
  requestId?: string;
  metadata?: Record<string, unknown>;
}

export type AgentRunStatus = "running" | "completed" | "failed" | "needs_human";

export interface AgentRunStart {
  agentName: string;
  triggerType: string;
  triggerId?: string;
  inputRefs: string[];
  modelProvider: string;
  modelName: string;
  promptVersion: string;
  startedAt: string;
}

export interface AgentRunFinish {
  runId: string;
  status: Exclude<AgentRunStatus, "running">;
  outputSummary?: string;
  proposedActions: Array<{ kind: string; id: string; status: string }>;
  completedAt: string;
  errorCode?: string;
}

export interface AgentRepository {
  startAgentRun(input: AgentRunStart): Promise<{ id: string }>;
  finishAgentRun(input: AgentRunFinish): Promise<void>;
  createVerificationTask(
    proposal: VerificationTaskProposal,
    audit: Omit<AuditEvent, "entityId">,
  ): Promise<{ id: string }>;
  transitionVerificationTask(input: {
    taskId: string;
    expectedStatus: VerificationTaskStatus;
    nextStatus: VerificationTaskStatus;
    actorId: string;
    actorRole: ActorRole;
    occurredAt: string;
    response?: VerificationTaskResponse;
    reason?: string;
  }): Promise<VerificationTaskRecord>;
  createNotice(
    notice: Omit<NoticeRecord, "id" | "status" | "approvedBy" | "approvedAt" | "publishedAt">,
    audit: Omit<AuditEvent, "entityId">,
  ): Promise<NoticeRecord>;
  transitionNotice(input: {
    noticeId: string;
    expectedStatus: NoticeStatus;
    nextStatus: NoticeStatus;
    actorId: string;
    actorRole: ActorRole;
    occurredAt: string;
    reason?: string;
  }): Promise<NoticeRecord>;
}

export interface EvidenceRetriever {
  search(query: string, locationLabel?: string, locale?: string): Promise<SourceEvidence[]>;
}

export interface Clock {
  now(): Date;
}
