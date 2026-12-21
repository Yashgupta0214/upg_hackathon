"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Bot, ExternalLink, RotateCcw, Send, ShieldCheck } from "lucide-react";
import { apiData } from "@/lib/api-client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type GuidanceSource = {
  id: string;
  title: string;
  body_md: string;
  source_name: string;
  source_url?: string | null;
  reviewed_at?: string | null;
};

type GuidanceResult = {
  answer: string;
  grounded: boolean;
  mode?: "agent" | "retrieval";
  note?: string;
  sources: GuidanceSource[];
};

type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  text: string;
  result?: GuidanceResult & { cachedAt?: string; fromOfflineCache?: boolean };
};

type SavedGuidance = { result: GuidanceResult; savedAt: string };

const GUIDANCE_CACHE_INDEX = "safesos-guidance-cache-v1:index";
const GUIDANCE_CACHE_PREFIX = "safesos-guidance-cache-v1:item:";
const MAX_CACHED_GUIDANCE = 20;
const MAX_GUIDANCE_CACHE_AGE_MS = 7 * 24 * 60 * 60 * 1_000;

const SUGGESTED_PROMPTS = [
  "What should I do during extreme heat?",
  "How do I stay safe in a flash flood?",
  "What precautions help with severe air quality?",
];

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

function makeMessageId() {
  return typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export function GroundedHelp({ language, variant = "card" }: { language: string; variant?: "card" | "drawer" }) {
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const inputId = variant === "drawer" ? "guidance-question-drawer" : "guidance-question";

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [messages, busy]);

  async function submitQuestion(rawQuestion: string) {
    const trimmed = rawQuestion.trim();
    if (trimmed.length < 3 || busy) return;
    setError("");
    setQuestion("");
    setBusy(true);
    setMessages((prev) => [...prev, { id: makeMessageId(), role: "user", text: trimmed }]);

    try {
      const fresh = await apiData<GuidanceResult>("/api/v1/chat", {
        method: "POST",
        body: JSON.stringify({ question: trimmed, language }),
      });
      await saveGuidance(trimmed, language, fresh);
      setMessages((prev) => [...prev, { id: makeMessageId(), role: "assistant", text: fresh.answer, result: fresh }]);
    } catch (cause) {
      const saved = await readGuidance(trimmed, language);
      if (saved) {
        const offlineNote = `Showing guidance saved ${new Date(saved.savedAt).toLocaleString(language.startsWith("hi") ? "hi-IN" : language.startsWith("mr") ? "mr-IN" : "en-IN")}. It may be outdated; check the source before acting.`;
        setMessages((prev) => [
          ...prev,
          {
            id: makeMessageId(),
            role: "assistant",
            text: saved.result.answer,
            result: { ...saved.result, cachedAt: saved.savedAt, fromOfflineCache: true, note: offlineNote },
          },
        ]);
      } else {
        setError(cause instanceof Error ? cause.message : "Approved guidance is unavailable.");
      }
    } finally {
      setBusy(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void submitQuestion(question);
  }

  const locale = language.startsWith("hi") ? "hi-IN" : language.startsWith("mr") ? "mr-IN" : "en-IN";
  const body = (
    <div className={variant === "drawer" ? "flex h-full min-h-0 flex-col" : "flex flex-col"}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-secondary text-primary">
            <Bot aria-hidden="true" className="size-5" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-semibold tracking-[-0.02em] text-foreground">Surakshit SOS Safety Assistant</h2>
              <Badge variant="outline" className="border-border bg-background text-[0.7rem] font-medium text-muted-foreground">
                <ShieldCheck aria-hidden="true" className="mr-1 size-3 text-primary" />
                Source-grounded
              </Badge>
            </div>
            <p className="mt-1 text-xs leading-5 text-muted-foreground sm:text-sm">
              Ask about heat, floods, air quality, water, or local hazards. Replies cite approved guidance and never invent emergency instructions.
            </p>
          </div>
        </div>
        {messages.length > 0 ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => { setMessages([]); setError(""); }}
            className="shrink-0 gap-1.5 text-xs text-muted-foreground hover:text-foreground"
            aria-label="Clear conversation"
          >
            <RotateCcw aria-hidden="true" className="size-3.5" />
            <span className="hidden sm:inline">Clear</span>
          </Button>
        ) : null}
      </div>

      <div
        aria-live="polite"
        className={`mt-4 flex-1 space-y-3 overflow-y-auto rounded-xl border border-border bg-background p-3 sm:p-4 ${variant === "drawer" ? "min-h-60" : "max-h-72 min-h-36 sm:max-h-96"}`}
      >
        {messages.length === 0 && !busy ? (
          <div className="space-y-3">
            <div className="max-w-[92%] min-w-0 break-words rounded-2xl rounded-tl-sm border border-border bg-card px-3.5 py-2.5 text-sm leading-6 text-foreground [overflow-wrap:anywhere]">
              Hi — ask me a safety question and I&apos;ll check approved guidance for your area. For immediate danger, call <a href="tel:112" className="font-semibold text-primary underline-offset-4 hover:underline">112</a>.
            </div>
            <div className="flex flex-wrap gap-2">
              {SUGGESTED_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => void submitQuestion(prompt)}
                  className="min-h-10 rounded-full border border-border bg-card px-3 py-2 text-left text-xs font-medium leading-5 text-foreground transition-colors hover:border-primary/40 hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:min-h-0 sm:py-1.5"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : null}

        {messages.map((message) =>
          message.role === "user" ? (
            <div key={message.id} className="flex justify-end">
              <div className="max-w-[85%] min-w-0 break-words rounded-2xl rounded-tr-sm bg-primary px-3.5 py-2.5 text-sm leading-6 text-primary-foreground [overflow-wrap:anywhere]">
                {message.text}
              </div>
            </div>
          ) : (
            <div key={message.id} className="flex justify-start">
              <div className="max-w-[92%] min-w-0 break-words rounded-2xl rounded-tl-sm border border-border bg-card px-3.5 py-2.5 text-sm leading-6 text-foreground [overflow-wrap:anywhere]">
                <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
                  <span className="text-[0.7rem] font-semibold text-muted-foreground">Surakshit SOS Assistant</span>
                  {message.result?.fromOfflineCache ? (
                    <Badge variant="outline" className="border-amber-300 bg-amber-50 px-1.5 py-0 text-[0.65rem] font-medium text-amber-900">Saved offline</Badge>
                  ) : message.result?.mode === "agent" ? (
                    <Badge variant="outline" className="border-border bg-secondary px-1.5 py-0 text-[0.65rem] font-medium text-primary">AI · Grounded</Badge>
                  ) : message.result?.mode === "retrieval" ? (
                    <Badge variant="outline" className="border-border bg-muted px-1.5 py-0 text-[0.65rem] font-medium text-muted-foreground">Approved guidance</Badge>
                  ) : null}
                </div>
                <p className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{message.text}</p>
                {message.result?.fromOfflineCache && message.result.cachedAt ? (
                  <p className="mt-2 text-xs font-medium text-amber-800">
                    Saved {new Date(message.result.cachedAt).toLocaleString(locale)} · may be out of date.
                  </p>
                ) : null}
                {message.result?.note ? (
                  <p className="mt-2 text-xs leading-5 text-muted-foreground">{message.result.note}</p>
                ) : null}
                {message.result?.sources.length ? (
                  <ul className="mt-2.5 space-y-1.5 border-t border-border pt-2.5">
                    {message.result.sources.map((source) => (
                      <li key={source.id} className="min-w-0 text-xs">
                        <a
                          href={source.source_url || undefined}
                          target={source.source_url ? "_blank" : undefined}
                          rel={source.source_url ? "noreferrer" : undefined}
                          className="inline-flex max-w-full items-center gap-1.5 break-words font-medium text-primary underline-offset-4 hover:underline [overflow-wrap:anywhere]"
                        >
                          <span className="min-w-0 break-words [overflow-wrap:anywhere]">{source.title}</span>
                          {source.source_url ? <ExternalLink aria-hidden="true" className="size-3 shrink-0" /> : null}
                        </a>
                        <span className="block text-muted-foreground">
                          {source.source_name} · reviewed {source.reviewed_at ? new Date(source.reviewed_at).toLocaleDateString("en-IN") : "date unavailable"}
                        </span>
                        {source.body_md ? (
                          <p className="mt-1 whitespace-pre-wrap break-words text-xs leading-5 text-foreground/90 [overflow-wrap:anywhere]">
                            {source.body_md}
                          </p>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                ) : null}
                {message.result && !message.result.grounded ? (
                  <p className="mt-2 text-xs font-medium text-muted-foreground">
                    No approved source matched. For immediate danger, call <a href="tel:112" className="text-primary underline-offset-4 hover:underline">112</a>.
                  </p>
                ) : null}
              </div>
            </div>
          ),
        )}

        {busy ? (
          <div className="flex justify-start">
            <div className="rounded-2xl rounded-tl-sm border border-border bg-card px-3.5 py-2.5 text-sm text-muted-foreground">
              Checking approved guidance…
            </div>
          </div>
        ) : null}
        <div ref={bottomRef} />
      </div>

      {error ? <p role="alert" className="mt-2.5 break-words text-xs font-medium text-destructive [overflow-wrap:anywhere]">{error}</p> : null}

      <form onSubmit={handleSubmit} className="mt-3 flex gap-2">
        <div className="min-w-0 flex-1">
          <Label htmlFor={inputId} className="sr-only">Ask Surakshit SOS safety assistant</Label>
          <Input
            id={inputId}
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            minLength={3}
            maxLength={1000}
            placeholder="Ask a safety question (e.g. heatwave tips)…"
            required
            className="min-h-11 bg-background"
          />
        </div>
        <Button type="submit" disabled={busy || question.trim().length < 3} className="min-h-11 shrink-0 gap-1.5 px-3 sm:px-4">
          <Send aria-hidden="true" className="size-4" />
          <span>{busy ? "Sending…" : "Send"}</span>
        </Button>
      </form>
    </div>
  );

  if (variant === "drawer") return body;

  return (
    <Card className="rounded-2xl border-border bg-card shadow-none">
      <CardContent className="p-4 sm:p-5">{body}</CardContent>
    </Card>
  );
}
