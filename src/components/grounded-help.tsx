"use client";

import { useState, type FormEvent } from "react";
import { BookOpenCheck, ExternalLink, Search } from "lucide-react";
import { apiData } from "@/lib/api-client";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type GuidanceResult = { answer: string; grounded: boolean; mode?: "agent" | "retrieval"; note?: string; sources: Array<{ id: string; title: string; body_md: string; source_name: string; source_url?: string | null; reviewed_at?: string | null }> };
type SavedGuidance = { result: GuidanceResult; savedAt: string };
const GUIDANCE_CACHE_INDEX = "safesos-guidance-cache-v1:index";
const GUIDANCE_CACHE_PREFIX = "safesos-guidance-cache-v1:item:";
const MAX_CACHED_GUIDANCE = 20;
const MAX_GUIDANCE_CACHE_AGE_MS = 7 * 24 * 60 * 60 * 1_000;

async function guidanceCacheKey(question: string, language: string): Promise<string> {
  const bytes = new TextEncoder().encode(`${language.trim().toLowerCase()}\u0000${question.trim().toLocaleLowerCase()}`);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function saveGuidance(question: string, language: string, result: GuidanceResult): Promise<string | undefined> {
  const savedAt = new Date().toISOString();
  try {
    const key = await guidanceCacheKey(question, language);
    const index = JSON.parse(localStorage.getItem(GUIDANCE_CACHE_INDEX) ?? "[]");
    const previousKeys = Array.isArray(index) ? index.filter((item): item is string => typeof item === "string" && item !== key) : [];
    const nextKeys = [key, ...previousKeys].slice(0, MAX_CACHED_GUIDANCE);
    for (const oldKey of previousKeys.slice(MAX_CACHED_GUIDANCE - 1)) localStorage.removeItem(`${GUIDANCE_CACHE_PREFIX}${oldKey}`);
    localStorage.setItem(`${GUIDANCE_CACHE_PREFIX}${key}`, JSON.stringify({ result, savedAt } satisfies SavedGuidance));
    localStorage.setItem(GUIDANCE_CACHE_INDEX, JSON.stringify(nextKeys));
    return savedAt;
  } catch {
    return undefined;
  }
}

async function readGuidance(question: string, language: string): Promise<SavedGuidance | null> {
  try {
    const key = await guidanceCacheKey(question, language);
    const saved: unknown = JSON.parse(localStorage.getItem(`${GUIDANCE_CACHE_PREFIX}${key}`) ?? "null");
    if (!saved || typeof saved !== "object") return null;
    const candidate = saved as Partial<SavedGuidance>;
    const savedAt = typeof candidate.savedAt === "string" ? Date.parse(candidate.savedAt) : NaN;
    if (!Number.isFinite(savedAt) || Date.now() - savedAt > MAX_GUIDANCE_CACHE_AGE_MS || !candidate.result || typeof candidate.result.answer !== "string" || !Array.isArray(candidate.result.sources)) return null;
    return { result: candidate.result, savedAt: new Date(savedAt).toISOString() };
  } catch {
    return null;
  }
}

export function GroundedHelp({ language }: { language: string }) {
  const [question, setQuestion] = useState("");
  const [result, setResult] = useState<(GuidanceResult & { cachedAt?: string; fromOfflineCache?: boolean }) | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setResult(null); setBusy(true);
    try {
      const fresh = await apiData<GuidanceResult>("/api/v1/chat", { method: "POST", body: JSON.stringify({ question, language }) });
      await saveGuidance(question, language, fresh);
      setResult(fresh);
    } catch (cause) {
      const saved = await readGuidance(question, language);
      if (saved) setResult({ ...saved.result, cachedAt: saved.savedAt, fromOfflineCache: true, note: `Showing guidance saved ${new Date(saved.savedAt).toLocaleString(language.startsWith("hi") ? "hi-IN" : language.startsWith("mr") ? "mr-IN" : "en-IN")}. It may be outdated; check the source before acting.` });
      else setError(cause instanceof Error ? cause.message : "Approved guidance is unavailable.");
    }
    finally { setBusy(false); }
  }

  return <Card className="rounded-2xl border-border bg-card shadow-none"><CardContent className="p-4 sm:p-5"><div className="flex items-start gap-3"><span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-secondary text-primary"><BookOpenCheck className="size-5" /></span><div><h2 className="font-semibold">Search approved safety guidance</h2><p className="mt-1 text-sm leading-6 text-muted-foreground">Answers use reviewed guidance. With a server model configured, citations are checked against retrieved sources; otherwise this shows approved matches without generated claims.</p></div></div><form onSubmit={search} className="mt-4 flex flex-col gap-2 sm:flex-row"><div className="min-w-0 flex-1 space-y-2"><Label htmlFor="guidance-question" className="sr-only">Question</Label><Input id="guidance-question" value={question} onChange={(event) => setQuestion(event.target.value)} minLength={3} maxLength={1000} placeholder="Ask about heat, flooding, air quality, or other safety guidance" required className="min-h-11" /></div><Button disabled={busy} className="min-h-11 sm:shrink-0"><Search className="size-4" />{busy ? "Searching…" : "Search guidance"}</Button></form>{error ? <p role="alert" className="mt-3 text-sm text-destructive">{error}</p> : null}{result ? <div className="mt-4 rounded-xl border border-border bg-background p-4" aria-live="polite"><p className="text-sm leading-6">{result.answer}</p>{result.fromOfflineCache && result.cachedAt ? <p className="mt-2 text-xs font-medium text-amber-800">Saved {new Date(result.cachedAt).toLocaleString(language.startsWith("hi") ? "hi-IN" : language.startsWith("mr") ? "mr-IN" : "en-IN")} · may be out of date.</p> : null}{result.note ? <p className="mt-2 text-xs leading-5 text-muted-foreground">{result.note}</p> : null}{result.sources.length ? <ul className="mt-3 space-y-2 border-t border-border pt-3">{result.sources.map((source) => <li key={source.id} className="text-sm"><a href={source.source_url || undefined} target={source.source_url ? "_blank" : undefined} rel={source.source_url ? "noreferrer" : undefined} className="inline-flex min-h-11 items-center gap-2 font-medium text-primary underline-offset-4 hover:underline">{source.title}<ExternalLink className="size-3.5" /></a><p className="text-xs text-muted-foreground">{source.source_name} · reviewed {source.reviewed_at ? new Date(source.reviewed_at).toLocaleDateString("en-IN") : "date unavailable"}</p></li>)}</ul> : null}{!result.grounded ? <p className="mt-2 text-xs font-medium text-muted-foreground">No approved source matched. For immediate danger, call 112.</p> : null}</div> : null}</CardContent></Card>;
}
