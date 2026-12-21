import { NextResponse } from "next/server";
import { z } from "zod";
import { actor } from "../../../../../../lib/authorization";
import { errorResponse } from "../../../../../../lib/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export type Department = "police" | "fire" | "ambulance";

export type TriageSuggestion = {
  department: Department;
  confidence: "high" | "medium" | "low";
  reason: string;
  source: "llm" | "rules";
};

const requestSchema = z.object({
  reports: z
    .array(
      z.object({
        id: z.string().min(1).max(120),
        hazard_type: z.string().max(80).default("other"),
        title: z.string().max(240).optional().default(""),
        description: z.string().max(3000).default(""),
      }),
    )
    .min(1)
    .max(30),
});

const llmItemSchema = z.object({
  id: z.string(),
  department: z.enum(["police", "fire", "ambulance"]),
  confidence: z.enum(["high", "medium", "low"]).default("medium"),
  reason: z.string().trim().min(2).max(160),
});

const cacheStore = globalThis as typeof globalThis & {
  safeSOSTriageCache?: Map<string, TriageSuggestion>;
};

function cacheKey(report: { id: string; hazard_type: string; title?: string; description: string }): string {
  const snippet = `${report.hazard_type}|${report.title ?? ""}|${report.description.slice(0, 200)}`;
  let hash = 0;
  for (let i = 0; i < snippet.length; i++) {
    hash = (hash * 31 + snippet.charCodeAt(i)) | 0;
  }
  return `${report.id}:${hash}`;
}

function ruleBasedTriage(report: { hazard_type: string; title?: string; description: string }): TriageSuggestion {
  const text = `${report.hazard_type} ${report.title ?? ""} ${report.description}`.toLowerCase();

  if (/\b(fire|smoke|burn|flame|cylinder|blast|explosion|gas leak|short circuit|electrical fire|spark|blaze|wildfire|trap(?:ped)?)\b/.test(text) || report.hazard_type === "fire") {
    return {
      department: "fire",
      confidence: "high",
      reason: "Fire, smoke, gas, or rescue keywords detected",
      source: "rules",
    };
  }
  if (/\b(injur|bleed|unconscious|heart|chest pain|breathe|breath|asthma|hospital|ambulance|medical|pregnant|faint|seizure|snake ?bite|heatstroke|dehydrat|air quality|aqi|smog|chok|sick|fever|vomit|fracture|burn victim|casualt)\b/.test(text) || report.hazard_type === "heatwave" || report.hazard_type === "air_quality") {
    return {
      department: "ambulance",
      confidence: "high",
      reason: "Medical, injury, or health-risk context detected",
      source: "rules",
    };
  }
  if (/\b(flood|waterlog|drown|collapse|building|tree fell|landslide|rescue|stuck)\b/.test(text) || report.hazard_type === "flood") {
    return {
      department: "fire",
      confidence: "medium",
      reason: "Rescue or structural hazard typically routes to Fire",
      source: "rules",
    };
  }
  if (/\b(theft|rob|stole|attack|fight|assault|harass|crime|weapon|gun|knife|suspicious|missing|kidnap|riot|crowd|traffic|accident|jam|road ?block|pipeline|water leak|shortage|trespass|unsafe|danger|threat|police|law)\b/.test(text) || report.hazard_type === "public_safety" || report.hazard_type === "traffic" || report.hazard_type === "water_shortage") {
    return {
      department: "police",
      confidence: "medium",
      reason: "Public safety, traffic, or civic hazard context",
      source: "rules",
    };
  }
  return {
    department: "police",
    confidence: "low",
    reason: "Default civic safety dispatch for general report",
    source: "rules",
  };
}

function extractJsonArray(content: string): unknown[] | null {
  const trimmed = content.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = (fenced ? fenced[1] : trimmed).trim();
  const start = candidate.indexOf("[");
  const end = candidate.lastIndexOf("]");
  if (start === -1 || end === -1 || end <= start) {
    try {
      const obj = JSON.parse(candidate) as { results?: unknown; items?: unknown };
      if (Array.isArray(obj.results)) return obj.results;
      if (Array.isArray(obj.items)) return obj.items;
    } catch {
      return null;
    }
    return null;
  }
  try {
    const parsed = JSON.parse(candidate.slice(start, end + 1));
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export async function POST(request: Request) {
  const user = await actor(request.headers);
  if (!user) return errorResponse(401, "UNAUTHORIZED", "Unlock the admin desk first.");
  if (!["coordinator", "admin", "authority"].includes(user.role)) {
    return errorResponse(403, "FORBIDDEN", "Coordinator or admin access required.");
  }

  const parsed = requestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return errorResponse(400, "INVALID_REQUEST", "Provide 1 to 30 reports to classify.");
  }

  const cache = (cacheStore.safeSOSTriageCache ??= new Map());
  const suggestions: Record<string, TriageSuggestion> = {};
  const uncached: typeof parsed.data.reports = [];

  for (const report of parsed.data.reports) {
    const key = cacheKey(report);
    const hit = cache.get(key);
    if (hit) {
      suggestions[report.id] = hit;
    } else {
      uncached.push(report);
    }
  }

  if (uncached.length > 0) {
    const apiKey = process.env.OPENROUTER_API_KEY?.trim();
    const model = process.env.OPENROUTER_MODEL?.trim() || "openrouter/free";

    if (apiKey) {
      try {
        const promptItems = uncached.map((r) => ({
          id: r.id,
          hazard_type: r.hazard_type,
          title: r.title,
          description: r.description.slice(0, 600),
        }));

        const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
            "HTTP-Referer": process.env.BETTER_AUTH_URL?.trim() || "https://upghackathon-production.up.railway.app",
            "X-Title": "Surakshit SOS",
          },
          body: JSON.stringify({
            model,
            temperature: 0.1,
            max_tokens: 800,
            messages: [
              {
                role: "system",
                content:
                  "You are an emergency dispatch triage classifier. For each incident report, pick the single BEST primary department: \"police\" (crime, threats, public order, traffic, roadblocks, civic leaks/infrastructure, missing persons), \"fire\" (fire, smoke, gas leak, explosion, electrical spark, building collapse, flood/rescue, trapped people), or \"ambulance\" (injury, medical emergency, unconscious, bleeding, breathing trouble, severe AQI/heatstroke, casualties). Respond with ONLY a valid JSON array matching: [{\"id\":\"...\",\"department\":\"police|fire|ambulance\",\"confidence\":\"high|medium|low\",\"reason\":\"short 5-12 word reason\"}]. No markdown or extra text.",
              },
              {
                role: "user",
                content: JSON.stringify(promptItems),
              },
            ],
          }),
          signal: AbortSignal.timeout(7_000),
        });

        if (response.ok) {
          const payload = (await response.json()) as {
            choices?: Array<{ message?: { content?: string } }>;
          };
          const content = payload.choices?.[0]?.message?.content ?? "";
          const rawArray = extractJsonArray(content);
          if (rawArray) {
            const validIds = new Set(uncached.map((r) => r.id));
            for (const entry of rawArray) {
              const item = llmItemSchema.safeParse(entry);
              if (!item.success || !validIds.has(item.data.id)) continue;
              const match = uncached.find((r) => r.id === item.data.id);
              if (!match) continue;
              const result: TriageSuggestion = {
                department: item.data.department,
                confidence: item.data.confidence,
                reason: item.data.reason,
                source: "llm",
              };
              suggestions[match.id] = result;
              cache.set(cacheKey(match), result);
            }
          }
        }
      } catch {
        // Fall back to deterministic rules below for any unclassified reports.
      }
    }

    // Ensure every report receives a deterministic fallback if LLM missed or timed out.
    for (const report of uncached) {
      if (!suggestions[report.id]) {
        suggestions[report.id] = ruleBasedTriage(report);
      }
    }

    // Cap in-memory cache size safely.
    while (cache.size > 300) {
      const oldest = cache.keys().next().value;
      if (oldest === undefined) break;
      cache.delete(oldest);
    }
  }

  return NextResponse.json(
    { data: { suggestions } },
    { headers: { "Cache-Control": "no-store" } },
  );
}
