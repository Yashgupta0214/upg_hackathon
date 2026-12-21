import { NextResponse } from "next/server";
import { z } from "zod";
import {
  OpenRouterResponsesSafetyAgent,
  PostgresAgentRepository,
  SafeSOSApiEvidenceRetriever,
  SafetyWorkflowAgent,
  WorkflowToolHost,
} from "../../../../../../packages/agent/src/index.js";
import { actor } from "../../../../../../lib/authorization";
import { database } from "../../../../../../lib/db";
import { errorResponse } from "../../../../../../lib/errors";

const inputSchema = z.object({
  objective: z.string().trim().min(8).max(2_000),
  locale: z.string().trim().min(2).max(35).default("en-IN"),
}).strict();

export const runtime = "nodejs";

export async function POST(request: Request) {
  const user = await actor(request.headers);
  if (!user) return errorResponse(401, "UNAUTHORIZED", "Sign in first.");
  if (!["coordinator", "admin", "authority"].includes(user.role)) {
    return errorResponse(403, "FORBIDDEN", "Coordinator access required.");
  }

  const parsed = inputSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return errorResponse(400, "INVALID_AGENT_REQUEST", "Provide a valid workflow objective and locale.");

  const apiKey = process.env.OPENROUTER_API_KEY;
  const model = process.env.OPENROUTER_MODEL;
  const appUrl = process.env.BETTER_AUTH_URL;
  const maxReviewAgeDays = Number(process.env.GUIDANCE_MAX_REVIEW_AGE_DAYS);
  if (!apiKey || !model || !appUrl || !Number.isFinite(maxReviewAgeDays) || maxReviewAgeDays <= 0) {
    return errorResponse(503, "AGENT_NOT_CONFIGURED", "The workflow agent is not configured.");
  }

  try {
    const db = database();
    const [resourcesResult, assigneesResult] = await Promise.all([
      db.query<{ id: string; name: string; resource_type: string; availability: string }>(
        `SELECT id, name, resource_type, availability
           FROM resources WHERE is_active ORDER BY name LIMIT 100`,
      ),
      db.query<{ id: string; display_name: string | null; role: "verifier" | "coordinator" | "admin" | "authority" }>(
        `SELECT id, display_name, role FROM app_users
          WHERE is_active AND role IN ('verifier','coordinator','admin','authority')
          ORDER BY role, display_name LIMIT 100`,
      ),
    ]);
    const evidence = await new SafeSOSApiEvidenceRetriever(
      appUrl,
      maxReviewAgeDays * 24 * 60 * 60 * 1_000,
    ).search(parsed.data.objective, undefined, parsed.data.locale);

    const repository = new PostgresAgentRepository(db);
    const workflow = new SafetyWorkflowAgent(repository);
    const toolHost = new WorkflowToolHost(workflow);
    const agent = new OpenRouterResponsesSafetyAgent(apiKey, model, toolHost, appUrl);
    const result = await agent.run({
      objective: parsed.data.objective,
      locale: parsed.data.locale,
      actorId: user.id,
      isTest: process.env.DEMO_MODE === "true",
      evidence,
      resources: resourcesResult.rows.map((resource) => ({
        id: resource.id,
        name: resource.name,
        type: resource.resource_type,
        availability: resource.availability,
      })),
      assignees: assigneesResult.rows.map((assignee) => ({
        userId: assignee.id,
        displayName: assignee.display_name ?? "Verifier",
        role: assignee.role,
        isActive: true,
      })),
      // Trusted target-area geometry has no backend source yet, so this route
      // cannot create notice drafts until one is added.
      allowedTargetAreas: [],
    });

    return NextResponse.json({ data: result });
  } catch {
    return errorResponse(503, "AGENT_UNAVAILABLE", "The workflow agent could not complete this request.");
  }
}
