import { NextResponse } from "next/server";
import { z } from "zod";
import {
  GroundedChatAgent,
  OpenRouterResponsesGroundedModel,
  SafeSOSApiEvidenceRetriever,
} from "../../../../packages/agent/src/index.js";
import { errorResponse } from "../../../../lib/errors";

const schema = z.object({
  question: z.string().trim().min(3).max(1_000),
  hazard: z.string().trim().min(1).max(64).optional(),
  language: z.string().trim().min(2).max(35).default("en-IN"),
}).strict();

export const runtime = "nodejs";

export async function POST(request: Request) {
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return errorResponse(400, "INVALID_QUESTION", "Question data is invalid.");

  const apiKey = process.env.OPENROUTER_API_KEY;
  const modelName = process.env.OPENROUTER_MODEL;
  const appUrl = process.env.BETTER_AUTH_URL;
  const maxReviewAgeDays = Number(process.env.GUIDANCE_MAX_REVIEW_AGE_DAYS);
  if (!apiKey || !modelName || !appUrl || !Number.isFinite(maxReviewAgeDays) || maxReviewAgeDays <= 0) {
    return errorResponse(503, "CHAT_NOT_CONFIGURED", "Grounded assistance is not configured.");
  }

  try {
    const retriever = new SafeSOSApiEvidenceRetriever(
      appUrl,
      maxReviewAgeDays * 24 * 60 * 60 * 1_000,
    );
    const model = new OpenRouterResponsesGroundedModel(apiKey, modelName, appUrl);
    const agent = new GroundedChatAgent(retriever, model);
    const question = parsed.data.hazard
      ? `${parsed.data.question}\nHazard context: ${parsed.data.hazard}`
      : parsed.data.question;
    const answer = await agent.ask({ question, locale: parsed.data.language });

    return NextResponse.json(
      {
        data: {
          answer: answer.text,
          sources: answer.citations.map((citation) => ({
            id: citation.evidenceId,
            title: citation.title,
            source_name: citation.sourceName,
            source_url: citation.sourceUrl,
            reviewed_at: citation.issuedAt,
          })),
          grounded: answer.state === "grounded",
          state: answer.state,
          ...(answer.note ? { note: answer.note } : {}),
        },
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return errorResponse(503, "SERVICE_UNAVAILABLE", "Grounded assistance is temporarily unavailable.");
  }
}
