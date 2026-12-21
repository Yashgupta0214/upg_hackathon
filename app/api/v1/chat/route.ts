import { NextResponse } from "next/server";
import { z } from "zod";
import { GroundedChatAgent, OpenRouterResponsesGroundedModel, SafeSOSApiEvidenceRetriever } from "../../../../packages/agent/src/index.js";
import { database } from "../../../../lib/db";
import { errorResponse } from "../../../../lib/errors";

const schema = z.object({
  question: z.string().trim().min(3).max(1000),
  hazard: z.string().trim().min(1).max(64).optional(),
  language: z.string().trim().min(2).max(35).default("en-IN"),
}).strict();

const STOP_WORDS = new Set([
  "what", "when", "where", "which", "should", "would", "could", "during", "about",
  "there", "their", "have", "with", "from", "this", "that", "into", "your", "help",
  "please", "how", "can", "are", "the", "and", "for", "not", "but", "you", "all",
]);

export const runtime = "nodejs";

export async function POST(request: Request) {
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return errorResponse(400, "INVALID_QUESTION", "Question data is invalid.");
  const { question, hazard, language } = parsed.data;

  const apiKey = process.env.OPENROUTER_API_KEY;
  const modelName = process.env.OPENROUTER_MODEL;
  const appUrl = process.env.BETTER_AUTH_URL;
  const maxReviewAgeDays = Number(process.env.GUIDANCE_MAX_REVIEW_AGE_DAYS);
  const modelConfigured = apiKey && modelName && appUrl && Number.isFinite(maxReviewAgeDays) && maxReviewAgeDays > 0;
  if (modelConfigured) {
    try {
      const agent = new GroundedChatAgent(
        new SafeSOSApiEvidenceRetriever(appUrl, maxReviewAgeDays * 24 * 60 * 60 * 1_000),
        new OpenRouterResponsesGroundedModel(apiKey, modelName, appUrl),
      );
      const result = await agent.ask({
        question: hazard ? `${question}\nHazard context: ${hazard}` : question,
        locale: language,
      });
      return NextResponse.json({ data: {
        answer: result.text,
        grounded: result.state === "grounded",
        state: result.state,
        mode: "agent",
        sources: result.citations.map((citation) => ({
          id: citation.evidenceId,
          title: citation.title,
          body_md: "",
          source_name: citation.sourceName,
          source_url: citation.sourceUrl,
          reviewed_at: citation.issuedAt,
        })),
        note: result.note,
      } }, { headers: { "Cache-Control": "no-store" } });
    } catch {
      // Keep approved-text search available if the model provider is unavailable.
    }
  }

  try {
    const terms = Array.from(new Set(
      question
        .split(/[^\p{L}\p{N}]+/u)
        .map((term) => term.toLowerCase())
        .filter((term) => term.length > 2 && /^[\p{L}\p{N}]+$/u.test(term) && !STOP_WORDS.has(term)),
    )).slice(0, 8);
    const result = await database().query(
      `SELECT id,title,body_md,source_name,source_url,reviewed_at
       FROM guidance_articles
       WHERE status='approved'
         AND ($1::text IS NULL OR hazard_type=$1)
         AND (language=$2 OR language='en-IN')
         AND ($3::text[] IS NULL OR to_tsvector('simple',title||' '||body_md) @@ to_tsquery('simple',array_to_string($3,' | ')))
       ORDER BY reviewed_at DESC NULLS LAST
       LIMIT 5`,
      [hazard ?? null, language, terms.length ? terms : null],
    );
    return NextResponse.json({ data: {
      answer: result.rows.length
        ? "Here are approved guidance matches. Check the linked source and review date below."
        : "I could not find approved guidance for that question. For immediate danger, contact emergency services at 112.",
      sources: result.rows,
      grounded: result.rows.length > 0,
      mode: "retrieval",
      note: modelConfigured ? "The model provider was unavailable. Showing approved guidance matches." : "The model provider is not configured. Showing approved guidance matches.",
    } }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return errorResponse(503, "SERVICE_UNAVAILABLE", "Guidance search unavailable.");
  }
}
