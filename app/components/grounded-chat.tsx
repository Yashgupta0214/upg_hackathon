"use client";

import { useState } from "react";

type ChatResult = {
  answer: string;
  grounded: boolean;
  state: string;
  note?: string;
  sources: Array<{ id: string; title: string; source_name: string; source_url?: string; reviewed_at?: string }>;
};

export function GroundedChat() {
  const [question, setQuestion] = useState("");
  const [result, setResult] = useState<ChatResult | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function ask(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setResult(null);
    try {
      const response = await fetch("/api/v1/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ question, language: "en-IN" }) });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error?.message ?? "Could not get an answer.");
      setResult(payload.data as ChatResult);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not get an answer."); }
    finally { setBusy(false); }
  }

  return <section aria-labelledby="chat-heading">
    <h2 id="chat-heading">Ask about safety guidance</h2>
    <p>Answers use approved guidance and show their sources. For immediate danger, contact local emergency services.</p>
    <form onSubmit={ask}>
      <label htmlFor="safety-question">Your question</label>
      <textarea id="safety-question" required minLength={3} maxLength={1_000} value={question} onChange={(event) => setQuestion(event.target.value)} rows={4} />
      <button type="submit" disabled={busy || question.trim().length < 3}>{busy ? "Checking guidance…" : "Ask"}</button>
    </form>
    {error && <p role="alert">{error}</p>}
    {result && <article aria-live="polite">
      <h3>{result.grounded ? "Answer from approved guidance" : "Not enough approved guidance"}</h3>
      <p>{result.answer}</p>
      {result.note && <p>{result.note}</p>}
      {result.sources.length > 0 && <><h4>Sources</h4><ul>{result.sources.map((source) => <li key={source.id}>{source.source_url ? <a href={source.source_url} target="_blank" rel="noreferrer">{source.title}</a> : source.title} — {source.source_name}{source.reviewed_at ? ` (reviewed ${source.reviewed_at})` : ""}</li>)}</ul></>}
    </article>}
  </section>;
}
