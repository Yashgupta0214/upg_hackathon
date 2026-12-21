"use client";

import { useState } from "react";

type AgentResult = { state: string; summary: string; actions: Array<{ kind: string; id: string; status: string }> };
type ReviewTask = { id: string; task_type: string; prompt: string; response: { outcome?: string; observedAt?: string; note?: string } | null; assigned_to: string; submitted_at: string | null };

export function AgentConsole() {
  const [objective, setObjective] = useState("");
  const [result, setResult] = useState<AgentResult | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [tasks, setTasks] = useState<ReviewTask[]>([]);
  const [reviewReasons, setReviewReasons] = useState<Record<string, string>>({});
  const [reviewMessage, setReviewMessage] = useState("");

  async function run(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setResult(null);
    try {
      const response = await fetch("/api/v1/admin/agent/run", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ objective, locale: "en-IN" }) });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error?.message ?? "The workflow could not run.");
      setResult(payload.data as AgentResult);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "The workflow could not run."); }
    finally { setBusy(false); }
  }

  async function loadSubmitted() {
    setReviewMessage("");
    try {
      const response = await fetch("/api/v1/tasks?status=submitted", { cache: "no-store" });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error?.message ?? "Could not load submitted tasks.");
      setTasks(payload.data as ReviewTask[]);
    } catch (cause) { setReviewMessage(cause instanceof Error ? cause.message : "Could not load submitted tasks."); }
  }

  async function review(taskId: string, decision: string) {
    const reason = reviewReasons[taskId]?.trim() ?? "";
    if (reason.length < 3) { setReviewMessage("Enter a review reason of at least 3 characters."); return; }
    setReviewMessage("");
    try {
      const response = await fetch(`/api/v1/admin/tasks/${taskId}/review`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ decision, reason }) });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error?.message ?? "Review could not be saved.");
      setTasks((current) => current.filter((task) => task.id !== taskId));
      setReviewMessage(`Task reviewed: ${decision.replaceAll("_", " ")}.`);
    } catch (cause) { setReviewMessage(cause instanceof Error ? cause.message : "Review could not be saved."); }
  }

  return <main>
    <h1>Coordinator agent</h1>
    <p>Ask the agent to prepare resource verification tasks. A human verifier must confirm each result. The agent cannot approve or publish notices.</p>
    <form onSubmit={run}>
      <label htmlFor="agent-objective">Workflow objective</label>
      <textarea id="agent-objective" required minLength={8} maxLength={2_000} value={objective} onChange={(event) => setObjective(event.target.value)} rows={5} placeholder="For example: check whether the listed cooling centres are open today." />
      <button type="submit" disabled={busy || objective.trim().length < 8}>{busy ? "Running workflow…" : "Run workflow"}</button>
    </form>
    {error && <p role="alert">{error}</p>}
    {result && <section aria-live="polite"><h2>Workflow result: {result.state.replaceAll("_", " ")}</h2><p>{result.summary}</p><h3>Recorded actions</h3>{result.actions.length === 0 ? <p>No tasks were created.</p> : <ul>{result.actions.map((action) => <li key={`${action.kind}-${action.id}`}>{action.kind.replaceAll("_", " ")} <code>{action.id}</code> — {action.status}</li>)}</ul>}<p>Task review and verifier responses remain human decisions.</p></section>}
    <section aria-labelledby="review-heading">
      <h2 id="review-heading">Submitted task reviews</h2>
      <p>Review the verifier’s reported outcome and record a decision with your reason.</p>
      <button type="button" onClick={loadSubmitted}>Load submitted tasks</button>
      {reviewMessage && <p role="status">{reviewMessage}</p>}
      {tasks.length === 0 ? <p>No submitted tasks loaded.</p> : <ul>{tasks.map((task) => <li key={task.id}>
        <h3>{task.task_type.replaceAll("_", " ")}</h3><p>{task.prompt}</p>
        <p>Verifier result: {task.response?.outcome ?? "No outcome recorded"}</p>
        {task.response?.observedAt && <p>Observed: {task.response.observedAt}</p>}
        {task.response?.note && <p>Verifier note: {task.response.note}</p>}
        <label htmlFor={`review-reason-${task.id}`}>Review reason</label>
        <textarea id={`review-reason-${task.id}`} minLength={3} maxLength={1_000} value={reviewReasons[task.id] ?? ""} onChange={(event) => setReviewReasons({ ...reviewReasons, [task.id]: event.target.value })} rows={3} />
        <div>{(["confirmed", "not_confirmed", "conflicting", "unable_to_check"] as const).map((decision) => <button type="button" key={decision} onClick={() => review(task.id, decision)}>{decision.replaceAll("_", " ")}</button>)}</div>
      </li>)}</ul>}
    </section>
  </main>;
}
