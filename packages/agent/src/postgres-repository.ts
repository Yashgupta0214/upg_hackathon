import { applyNoticeTransition } from "./notice-policy.js";
import { applyVerificationTaskTransition } from "./verification-task-policy.js";
import type {
  AgentRepository,
  AgentRunFinish,
  AgentRunStart,
  AuditEvent,
  NoticeRecord,
  NoticeStatus,
  VerificationTaskRecord,
  VerificationTaskStatus,
  VerificationTaskProposal,
  VerificationTaskResponse,
} from "./types.js";

interface QueryResult {
  rows: Array<Record<string, unknown>>;
  rowCount: number | null;
}

interface SqlClient {
  query(text: string, values?: unknown[]): Promise<QueryResult>;
  release(): void;
}

export interface SqlPool {
  connect(): Promise<SqlClient>;
}

/** PostgreSQL/PostGIS adapter for the Person 2 schema. */
export class PostgresAgentRepository implements AgentRepository {
  constructor(private readonly pool: SqlPool) {}

  async startAgentRun(input: AgentRunStart): Promise<{ id: string }> {
    return this.transaction(async (client) => {
      const result = await client.query(
        `INSERT INTO agent_runs
          (agent_name, trigger_type, trigger_id, status, input_refs, model_provider, model_name, prompt_version, started_at)
         VALUES ($1, $2, $3, 'running', $4::jsonb, $5, $6, $7, $8)
         RETURNING id`,
        [
          input.agentName,
          input.triggerType,
          input.triggerId ?? null,
          JSON.stringify(input.inputRefs),
          input.modelProvider,
          input.modelName,
          input.promptVersion,
          input.startedAt,
        ],
      );
      return { id: requiredString(result.rows[0]?.id, "agent run id") };
    });
  }

  async finishAgentRun(input: AgentRunFinish): Promise<void> {
    await this.transaction(async (client) => {
      const result = await client.query(
        `UPDATE agent_runs
            SET status = $2,
                output_summary = $3,
                proposed_actions = $4::jsonb,
                completed_at = $5,
                error_code = $6
          WHERE id = $1 AND status = 'running'`,
        [input.runId, input.status, input.outputSummary ?? null, JSON.stringify(input.proposedActions), input.completedAt, input.errorCode ?? null],
      );
      if (result.rowCount !== 1) throw new Error("Agent run was missing or already finished.");
    });
  }

  async createVerificationTask(
    proposal: VerificationTaskProposal,
    audit: Omit<AuditEvent, "entityId">,
  ): Promise<{ id: string }> {
    return this.transaction(async (client) => {
      await this.lockIdempotencyKey(client, audit.requestId);
      const existing = await this.findIdempotentAction(client, audit.requestId, audit.action);
      if (existing) return { id: existing };

      await this.assertActiveAssignee(client, proposal.assignee.userId, proposal.assignee.role);
      if (proposal.resourceId) await this.assertActiveResource(client, proposal.resourceId);
      await this.assertEvidenceIds(client, proposal.evidenceIds);

      const inserted = await client.query(
        `INSERT INTO verification_tasks
          (resource_id, assigned_to, created_by, assigned_role, task_type, prompt, status, due_at)
         VALUES ($1, $2, $3, $4, $5, $6, 'open', $7)
         RETURNING id`,
        [
          proposal.resourceId,
          proposal.assignee.userId,
          auditActorUserId(audit),
          proposal.assignee.role,
          proposal.taskType,
          proposal.prompt,
          proposal.dueAt ?? null,
        ],
      );
      const id = requiredString(inserted.rows[0]?.id, "verification task id");
      await this.insertAudit(client, audit, id, undefined, {
        taskType: proposal.taskType,
        resourceId: proposal.resourceId,
        assigneeId: proposal.assignee.userId,
        evidenceIds: proposal.evidenceIds,
        status: "open",
      });
      return { id };
    });
  }

  async transitionVerificationTask(input: {
    taskId: string;
    expectedStatus: VerificationTaskStatus;
    nextStatus: VerificationTaskStatus;
    actorId: string;
    actorRole: AuditEvent["actorRole"];
    occurredAt: string;
    response?: VerificationTaskResponse;
    reason?: string;
  }): Promise<VerificationTaskRecord> {
    return this.transaction(async (client) => {
      const current = await this.loadTask(client, input.taskId, true);
      if (!current) throw new Error("Verification task not found.");
      if (current.status !== input.expectedStatus) {
        throw new Error(`Task state changed: expected ${input.expectedStatus}, found ${current.status}.`);
      }
      const { task, auditEvent } = applyVerificationTaskTransition(current, {
        nextStatus: input.nextStatus,
        actorId: input.actorId,
        actorRole: input.actorRole,
        occurredAt: input.occurredAt,
        response: input.response,
        reason: input.reason,
      });
      const updated = await client.query(
        `UPDATE verification_tasks
            SET status = $2,
                response = $3::jsonb,
                submitted_at = $4,
                reviewed_by = $5,
                reviewed_at = $6
          WHERE id = $1 AND status = $7`,
        [
          task.id,
          task.status,
          task.response ? JSON.stringify(task.response) : null,
          task.submittedAt ?? null,
          task.reviewedBy ?? null,
          task.reviewedAt ?? null,
          input.expectedStatus,
        ],
      );
      if (updated.rowCount !== 1) throw new Error("Verification task changed while applying transition.");
      await this.insertAudit(client, auditEvent, task.id, { status: current.status }, {
        status: task.status,
        response: task.response,
      });
      return task;
    });
  }

  async createNotice(
    notice: Omit<NoticeRecord, "id" | "status" | "approvedBy" | "approvedAt" | "publishedAt">,
    audit: Omit<AuditEvent, "entityId">,
  ): Promise<NoticeRecord> {
    return this.transaction(async (client) => {
      await this.lockIdempotencyKey(client, audit.requestId);
      const existing = await this.findIdempotentAction(client, audit.requestId, audit.action);
      if (existing) {
        const row = await this.loadNotice(client, existing);
        if (row) return row;
        throw new Error("An idempotent notice action exists without its notice record.");
      }

      await this.assertEvidenceIds(client, notice.sourceEvidenceIds, true);
      const geometryCheck = await client.query(
        `SELECT ST_IsValid(geometry) AND NOT ST_IsEmpty(geometry) AS valid
           FROM (SELECT ST_SetSRID(ST_GeomFromGeoJSON($1), 4326) AS geometry) target`,
        [JSON.stringify(notice.targetGeometry)],
      );
      if (geometryCheck.rows[0]?.valid !== true) throw new Error("Notice target geometry is invalid.");

      const sourceSummary = [
        ...notice.sourceEvidenceIds.map((evidenceId) => ({ kind: "evidence", evidenceId })),
        { kind: "target_area", targetAreaId: notice.targetAreaId, label: notice.targetArea },
      ];
      const inserted = await client.query(
        `INSERT INTO notices
          (notice_type, language, title, body, target_geometry, is_test, source_summary, expires_at, created_by, status)
         VALUES
          ($1, $2, $3, $4, ST_SetSRID(ST_GeomFromGeoJSON($5), 4326)::geography, $6, $7::jsonb, $8, $9, 'draft')
         RETURNING id`,
        [
          notice.hazardType,
          notice.language,
          notice.title,
          notice.body,
          JSON.stringify(notice.targetGeometry),
          notice.isTest,
          JSON.stringify(sourceSummary),
          notice.expiresAt ?? null,
          auditActorUserId(audit),
        ],
      );
      const id = requiredString(inserted.rows[0]?.id, "notice id");
      await this.insertAudit(client, audit, id, undefined, {
        hazardType: notice.hazardType,
        targetAreaId: notice.targetAreaId,
        sourceEvidenceIds: notice.sourceEvidenceIds,
        status: "draft",
        isTest: notice.isTest,
      });
      return { ...notice, id, status: "draft" };
    });
  }

  async transitionNotice(input: {
    noticeId: string;
    expectedStatus: NoticeStatus;
    nextStatus: NoticeStatus;
    actorId: string;
    actorRole: AuditEvent["actorRole"];
    occurredAt: string;
    reason?: string;
  }): Promise<NoticeRecord> {
    return this.transaction(async (client) => {
      const current = await this.loadNotice(client, input.noticeId, true);
      if (!current) throw new Error("Notice not found.");
      if (current.status !== input.expectedStatus) {
        throw new Error(`Notice state changed: expected ${input.expectedStatus}, found ${current.status}.`);
      }

      const { notice, auditEvent } = applyNoticeTransition(current, {
        nextStatus: input.nextStatus,
        actorId: input.actorId,
        actorRole: input.actorRole,
        occurredAt: input.occurredAt,
        reason: input.reason,
      });
      const updated = await client.query(
        `UPDATE notices
            SET status = $2,
                approved_by = $3,
                approved_at = $4,
                published_at = $5,
                updated_at = $6
          WHERE id = $1 AND status = $7`,
        [notice.id, notice.status, notice.approvedBy ?? null, notice.approvedAt ?? null, notice.publishedAt ?? null, input.occurredAt, input.expectedStatus],
      );
      if (updated.rowCount !== 1) throw new Error("Notice changed while applying transition.");
      await this.insertAudit(
        client,
        {
          ...auditEvent,
          requestId: undefined,
        },
        notice.id,
        { status: current.status },
        { status: notice.status, approvedBy: notice.approvedBy, publishedAt: notice.publishedAt },
      );
      return notice;
    });
  }

  private async loadNotice(client: SqlClient, id: string, forUpdate = false): Promise<NoticeRecord | undefined> {
    const result = await client.query(
      `SELECT id, notice_type, language, title, body,
              ST_AsGeoJSON(target_geometry::geometry) AS target_geometry,
              source_summary, expires_at, status, is_test, created_by, approved_by, approved_at, published_at
         FROM notices WHERE id = $1${forUpdate ? " FOR UPDATE" : ""}`,
      [id],
    );
    const row = result.rows[0];
    if (!row) return undefined;
    const metadata = parseSourceSummary(row.source_summary);
    const geometry = parseGeometry(row.target_geometry);
    if (!geometry) throw new Error("Stored notice has no valid target geometry.");
    return {
      id: requiredString(row.id, "notice id"),
      title: requiredString(row.title, "notice title"),
      body: requiredString(row.body, "notice body"),
      language: requiredString(row.language, "notice language"),
      hazardType: hazardFromNoticeType(requiredString(row.notice_type, "notice type")),
      targetAreaId: metadata.targetAreaId,
      targetArea: metadata.targetArea,
      targetGeometry: geometry,
      expiresAt: optionalIso(row.expires_at),
      sourceEvidenceIds: metadata.evidenceIds,
      isTest: row.is_test === true,
      status: noticeStatus(row.status),
      createdBy: optionalString(row.created_by) ?? "agent",
      approvedBy: optionalString(row.approved_by),
      approvedAt: optionalIso(row.approved_at),
      publishedAt: optionalIso(row.published_at),
    };
  }

  private async loadTask(client: SqlClient, id: string, forUpdate = false): Promise<VerificationTaskRecord | undefined> {
    const result = await client.query(
      `SELECT t.id, t.resource_id, t.assigned_to, t.assigned_role, t.task_type, t.prompt,
              t.status, t.due_at, t.response, t.submitted_at, t.reviewed_by, t.reviewed_at, t.created_at,
              u.display_name, u.is_active, u.role AS user_role,
              proposal.after_state AS proposal_state
         FROM verification_tasks t
         JOIN app_users u ON u.id = t.assigned_to
         LEFT JOIN LATERAL (
           SELECT after_state FROM audit_events
            WHERE entity_type = 'verification_task' AND entity_id = t.id AND action = 'verification_task_proposed'
            ORDER BY id LIMIT 1
         ) proposal ON true
        WHERE t.id = $1${forUpdate ? " FOR UPDATE OF t" : ""}`,
      [id],
    );
    const row = result.rows[0];
    if (!row) return undefined;
    const assigneeId = requiredString(row.assigned_to, "verification task assignee");
    const assignedRole = requiredAssigneeRole(row.user_role);
    if (requiredAssigneeRole(row.assigned_role) !== assignedRole) {
      throw new Error("Verification task assignee role no longer matches the assigned role.");
    }
    const proposalState = parseRecord(row.proposal_state);
    const evidenceIds = Array.isArray(proposalState.evidenceIds)
      ? proposalState.evidenceIds.filter((value): value is string => typeof value === "string")
      : [];
    return {
      id: requiredString(row.id, "verification task id"),
      resourceId: requiredString(row.resource_id, "verification resource id"),
      assignee: {
        userId: assigneeId,
        displayName: optionalString(row.display_name) ?? "Verifier",
        role: assignedRole,
        isActive: row.is_active === true,
      },
      taskType: requiredString(row.task_type, "verification task type"),
      prompt: requiredString(row.prompt, "verification task prompt"),
      evidenceIds,
      dueAt: optionalIso(row.due_at),
      createdBy: optionalString(proposalState.actorId) ?? "agent",
      createdAt: requiredIso(row.created_at, "verification task created time"),
      status: verificationTaskStatus(row.status),
      response: parseTaskResponse(row.response),
      submittedAt: optionalIso(row.submitted_at),
      reviewedBy: optionalString(row.reviewed_by),
      reviewedAt: optionalIso(row.reviewed_at),
    };
  }

  private async insertAudit(
    client: SqlClient,
    event: Omit<AuditEvent, "entityId"> | AuditEvent,
    entityId: string,
    beforeState?: Record<string, unknown>,
    afterState?: Record<string, unknown>,
  ): Promise<void> {
    await client.query(
      `INSERT INTO audit_events
        (actor_user_id, actor_type, action, entity_type, entity_id, before_state, after_state, reason, request_id, created_at)
       VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb, $8, $9, $10)`,
      [
        auditActorUserId(event),
        auditActorType(event.actorRole),
        event.action,
        event.entityType,
        entityId,
        beforeState ? JSON.stringify(beforeState) : null,
        afterState ? JSON.stringify(afterState) : event.metadata ? JSON.stringify(event.metadata) : null,
        event.reason ?? null,
        event.requestId ?? null,
        event.occurredAt,
      ],
    );
  }

  private async findIdempotentAction(client: SqlClient, requestId: string | undefined, action: string): Promise<string | undefined> {
    if (!requestId) return undefined;
    const result = await client.query(
      `SELECT entity_id FROM audit_events WHERE request_id = $1 AND action = $2 ORDER BY id DESC LIMIT 1`,
      [requestId, action],
    );
    return optionalString(result.rows[0]?.entity_id);
  }

  private async lockIdempotencyKey(client: SqlClient, requestId?: string): Promise<void> {
    if (!requestId) return;
    await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", [requestId]);
  }

  private async assertActiveAssignee(client: SqlClient, userId: string, role: string): Promise<void> {
    const result = await client.query(
      "SELECT 1 FROM app_users WHERE id = $1 AND is_active AND role = $2 LIMIT 1",
      [userId, role],
    );
    if (result.rows.length !== 1) throw new Error("Verification assignee is not an active user with the expected role.");
  }

  private async assertActiveResource(client: SqlClient, resourceId: string): Promise<void> {
    const result = await client.query("SELECT 1 FROM resources WHERE id = $1 AND is_active LIMIT 1", [resourceId]);
    if (result.rows.length !== 1) throw new Error("Verification resource is missing or inactive.");
  }

  private async assertEvidenceIds(client: SqlClient, evidenceIds: string[], required = false): Promise<void> {
    const ids = [...new Set(evidenceIds)];
    if (required && ids.length === 0) throw new Error("At least one evidence item is required.");
    if (ids.length === 0) return;
    const result = await client.query(
      `SELECT id::text AS id FROM guidance_articles
        WHERE id::text = ANY($1::text[]) AND status = 'approved' AND reviewed_at IS NOT NULL
       UNION
       SELECT id::text AS id FROM alerts
        WHERE id::text = ANY($1::text[]) AND source_id IS NOT NULL
          AND alert_status IN ('active', 'updated')
          AND (effective_at IS NULL OR effective_at <= now())
          AND (expires_at IS NULL OR expires_at > now())
       UNION
       SELECT i.id::text AS id FROM incidents i
        WHERE i.id::text = ANY($1::text[]) AND i.verification_state = 'verified'
       UNION
       SELECT e.id::text AS id FROM evidence_items e
         JOIN incidents i ON i.id = e.incident_id
        WHERE e.id::text = ANY($1::text[]) AND i.verification_state = 'verified'`,
      [ids],
    );
    const found = new Set(result.rows.map((row) => optionalString(row.id)).filter((id): id is string => id !== undefined));
    if (found.size !== ids.length) throw new Error("Evidence is missing, expired, unapproved, or unverified.");
  }

  private async transaction<T>(operation: (client: SqlClient) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      const result = await operation(client);
      await client.query("COMMIT");
      return result;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }
}

function auditActorType(role: AuditEvent["actorRole"]): "user" | "admin" | "authority" | "agent" | "system" {
  if (role === "coordinator" || role === "admin") return "admin";
  if (role === "resident" || role === "verifier") return "user";
  return role;
}

function auditActorUserId(event: { actorId: string; actorRole: AuditEvent["actorRole"] }): string | null {
  return event.actorRole === "agent" || event.actorRole === "system" ? null : event.actorId;
}

function requiredString(value: unknown, label: string): string {
  const result = optionalString(value);
  if (result === undefined) throw new Error(`Database returned no ${label}.`);
  return result;
}

function optionalString(value: unknown): string | undefined {
  if (typeof value === "string") return value;
  if (typeof value === "number") return String(value);
  return undefined;
}

function optionalIso(value: unknown): string | undefined {
  if (value instanceof Date) return value.toISOString();
  return optionalString(value);
}

function requiredIso(value: unknown, label: string): string {
  const result = optionalIso(value);
  if (result === undefined) throw new Error(`Database returned no ${label}.`);
  return result;
}

function noticeStatus(value: unknown): NoticeStatus {
  const statuses: NoticeStatus[] = ["draft", "pending_approval", "approved", "queued", "published", "rejected", "cancelled", "expired"];
  if (typeof value === "string" && statuses.includes(value as NoticeStatus)) return value as NoticeStatus;
  throw new Error("Database returned an unknown notice status.");
}

function hazardFromNoticeType(value: string): NoticeRecord["hazardType"] {
  const hazards: NoticeRecord["hazardType"][] = ["heatwave", "flood", "air_quality", "fire", "water_shortage", "traffic", "public_safety", "other"];
  return hazards.includes(value as NoticeRecord["hazardType"]) ? (value as NoticeRecord["hazardType"]) : "other";
}

function requiredAssigneeRole(value: unknown): VerificationTaskRecord["assignee"]["role"] {
  if (value === "verifier" || value === "coordinator" || value === "admin" || value === "authority") return value;
  throw new Error("Database returned an invalid verification task assignee role.");
}

function verificationTaskStatus(value: unknown): VerificationTaskStatus {
  const statuses: VerificationTaskStatus[] = ["open", "accepted", "submitted", "reviewed", "cancelled", "expired"];
  if (typeof value === "string" && statuses.includes(value as VerificationTaskStatus)) return value as VerificationTaskStatus;
  throw new Error("Database returned an unknown verification task status.");
}

function parseRecord(value: unknown): Record<string, unknown> {
  if (typeof value === "string") {
    try {
      const parsed: unknown = JSON.parse(value);
      return typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : {};
    } catch {
      return {};
    }
  }
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function parseTaskResponse(value: unknown): VerificationTaskRecord["response"] {
  const response = parseRecord(value);
  if (typeof response.outcome !== "string" || typeof response.observedAt !== "string") return undefined;
  return {
    outcome: response.outcome,
    observedAt: response.observedAt,
    ...(typeof response.note === "string" ? { note: response.note } : {}),
    ...(Array.isArray(response.evidenceIds)
      ? { evidenceIds: response.evidenceIds.filter((item): item is string => typeof item === "string") }
      : {}),
  };
}

function parseGeometry(value: unknown): NoticeRecord["targetGeometry"] | undefined {
  if (typeof value !== "string") return undefined;
  try {
    const parsed: unknown = JSON.parse(value);
    if (
      typeof parsed === "object" &&
      parsed !== null &&
      !Array.isArray(parsed) &&
      (parsed as Record<string, unknown>).type === "MultiPolygon" &&
      Array.isArray((parsed as Record<string, unknown>).coordinates)
    ) {
      return parsed as NoticeRecord["targetGeometry"];
    }
  } catch {
    return undefined;
  }
  return undefined;
}

function parseSourceSummary(value: unknown): { evidenceIds: string[]; targetAreaId: string; targetArea: string } {
  let items: unknown = value;
  if (typeof items === "string") {
    try {
      items = JSON.parse(items);
    } catch {
      items = [];
    }
  }
  const list = Array.isArray(items) ? items : [];
  const evidenceIds: string[] = [];
  let targetAreaId = "unknown";
  let targetArea = "Unknown area";
  for (const item of list) {
    if (typeof item !== "object" || item === null || Array.isArray(item)) continue;
    const value = item as Record<string, unknown>;
    if (value.kind === "evidence" && typeof value.evidenceId === "string") evidenceIds.push(value.evidenceId);
    if (value.kind === "target_area") {
      if (typeof value.targetAreaId === "string") targetAreaId = value.targetAreaId;
      if (typeof value.label === "string") targetArea = value.label;
    }
  }
  return { evidenceIds, targetAreaId, targetArea };
}
