import type { EvidenceRetriever, HazardType, SourceEvidence } from "./types.js";

interface GuidanceRow {
  id: string;
  hazard_type: string;
  title: string;
  body_md: string;
  source_name: string;
  source_url: string;
  reviewed_at: string | null;
  updated_at: string;
}

interface GuidanceResponse {
  data?: unknown;
}

/**
 * Reads only approved guidance from the real SafeSOS `/api/v1/guidance`
 * endpoint. It deliberately does not fetch alerts until the backend provides
 * a geospatial filter, because returning unrelated active warnings to a
 * hyperlocal question would be unsafe.
 */
export class SafeSOSApiEvidenceRetriever implements EvidenceRetriever {
  private readonly baseUrl: string;

  constructor(
    baseUrl: string,
    private readonly maxReviewedAgeMs: number,
    private readonly timeoutMs = 8_000,
  ) {
    const parsed = new URL(baseUrl);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      throw new Error("SafeSOS API base URL must use HTTP or HTTPS.");
    }
    if (!Number.isFinite(maxReviewedAgeMs) || maxReviewedAgeMs <= 0) {
      throw new Error("A positive guidance review freshness interval is required.");
    }
    this.baseUrl = parsed.toString().replace(/\/$/, "");
  }

  async search(query: string, _locationLabel?: string, locale = "en-IN"): Promise<SourceEvidence[]> {
    const url = new URL(`${this.baseUrl}/api/v1/guidance`);
    url.searchParams.set("lang", locale);
    url.searchParams.set("limit", "100");
    url.searchParams.set("offset", "0");

    const response = await fetch(url, {
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(this.timeoutMs),
    });
    if (!response.ok) {
      throw new Error(`SafeSOS guidance API returned HTTP ${response.status}.`);
    }

    const payload = (await response.json()) as GuidanceResponse;
    if (!Array.isArray(payload.data)) return [];

    const now = Date.now();
    const terms = tokenize(query);
    return payload.data
      .filter(isGuidanceRow)
      .map((row) => this.toEvidence(row, now))
      .filter((item): item is SourceEvidence => item !== undefined)
      .map((item) => ({ item, score: scoreMatch(item, terms) }))
      .filter(({ score }) => score > 0)
      .sort((left, right) => right.score - left.score)
      .slice(0, 12)
      .map(({ item }) => item);
  }

  private toEvidence(row: GuidanceRow, now: number): SourceEvidence | undefined {
    const reviewedAt = row.reviewed_at ? Date.parse(row.reviewed_at) : Number.NaN;
    if (!Number.isFinite(reviewedAt) || reviewedAt > now || now - reviewedAt > this.maxReviewedAgeMs) {
      return undefined;
    }
    return {
      id: row.id,
      title: row.title,
      excerpt: row.body_md,
      trust: "approved_guidance",
      sourceName: row.source_name,
      sourceUrl: row.source_url,
      issuedAt: row.reviewed_at ?? row.updated_at,
      fetchedAt: new Date(now).toISOString(),
      hazardType: isHazardType(row.hazard_type) ? row.hazard_type : "other",
    };
  }
}

function tokenize(value: string): string[] {
  return [...new Set(value.toLocaleLowerCase().match(/[\p{L}\p{N}]{2,}/gu) ?? [])];
}

function scoreMatch(item: SourceEvidence, terms: string[]): number {
  if (terms.length === 0) return 0;
  const title = item.title.toLocaleLowerCase();
  const body = item.excerpt.toLocaleLowerCase();
  return terms.reduce((score, term) => score + (title.includes(term) ? 3 : 0) + (body.includes(term) ? 1 : 0), 0);
}

function isGuidanceRow(value: unknown): value is GuidanceRow {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const row = value as Record<string, unknown>;
  return (
    typeof row.id === "string" &&
    typeof row.hazard_type === "string" &&
    typeof row.title === "string" &&
    typeof row.body_md === "string" &&
    typeof row.source_name === "string" &&
    typeof row.source_url === "string" &&
    (row.reviewed_at === null || typeof row.reviewed_at === "string") &&
    typeof row.updated_at === "string"
  );
}

function isHazardType(value: string): value is HazardType {
  return ["heatwave", "flood", "air_quality", "fire", "water_shortage", "traffic", "public_safety", "other"].includes(value);
}
