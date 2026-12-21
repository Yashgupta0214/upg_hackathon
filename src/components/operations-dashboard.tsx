"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { Activity, ArrowLeft, Bell, BellRing, Bot, ClipboardCheck, FileWarning, ShieldCheck, Siren } from "lucide-react";
import { apiData, ApiError, formatDate, isOperator, isVerifier, type Profile } from "@/lib/api-client";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

type Mode = "admin" | "verifier";
type Report = { id: string; category: string; description: string; report_status: string; submitted_at: string; observed_at?: string | null; hazard_type: string; incident_title: string; verification_state: string; latitude?: number | null; longitude?: number | null };
type TriageSuggestion = { department: "police" | "fire" | "ambulance"; confidence: "high" | "medium" | "low"; reason: string; source: "llm" | "rules" };
type Task = { id: string; incident_id?: string | null; resource_id?: string | null; task_type: string; prompt: string; status: string; due_at?: string | null; assigned_to?: string | null; assigned_role?: string | null; response?: { outcome?: string; observedAt?: string; note?: string } | null; submitted_at?: string | null };
type Notice = { id: string; notice_type: string; language: string; title: string; body: string; source_summary?: Array<{ title?: string; source_url?: string }>; status: string; is_test: boolean; expires_at?: string | null; created_at: string; target_count: number };
type Verifier = { id: string; display_name: string; email: string };
type Resident = { id: string; display_name: string; preferred_language: string };
type SourceHealth = { id: string; name: string; source_type: string; enabled: boolean; health_status: string; last_attempt_at?: string | null; last_success_at?: string | null };
type AuditEvent = { id: string; actor_type: string; action: string; entity_type: string; entity_id: string; reason?: string | null; created_at: string };

export function OperationsDashboard({ mode }: { mode: Mode }) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reports, setReports] = useState<Report[]>([]);
  const [triageMap, setTriageMap] = useState<Record<string, TriageSuggestion>>({});
  const [triageLoading, setTriageLoading] = useState(false);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [notices, setNotices] = useState<Notice[]>([]);
  const [verifiers, setVerifiers] = useState<Verifier[]>([]);
  const [residents, setResidents] = useState<Resident[]>([]);
  const [sources, setSources] = useState<SourceHealth[]>([]);
  const [audit, setAudit] = useState<AuditEvent[]>([]);
  const [agentObjective, setAgentObjective] = useState("Review current approved safety evidence and suggest any human verification checks needed nearby.");
  const [agentResult, setAgentResult] = useState<{ state: "completed" | "needs_human"; summary: string; actions: Array<{ kind: "verification_task" | "notice_draft"; id: string; status: string }> } | null>(null);
  const [agentBusy, setAgentBusy] = useState(false);
  const [adminPassword, setAdminPassword] = useState("");
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [passwordError, setPasswordError] = useState("");
  const [section, setSection] = useState("reports");
  const isAdmin = mode === "admin";

  const load = useCallback(async () => {
    setError("");
    try {
      const user = await apiData<Profile>("/api/v1/me");
      setProfile(user);
      if (mode === "admin") {
        if (!isOperator(user.role)) throw new ApiError("Coordinator or administrator access is required.", 403);
        const [reportResult, taskResult, noticeResult, verifierResult, residentResult] = await Promise.allSettled([
          apiData<Report[]>("/api/v1/admin/reports?limit=100"),
          apiData<Task[]>("/api/v1/tasks?status=submitted"),
          apiData<Notice[]>("/api/v1/admin/alerts/drafts"),
          apiData<Verifier[]>("/api/v1/admin/verifiers"),
          apiData<Resident[]>("/api/v1/admin/residents"),
        ]);
        if (reportResult.status === "fulfilled") {
          setReports(reportResult.value);
          const pendingReports = reportResult.value.filter((item) => ["submitted", "under_review"].includes(item.report_status)).slice(0, 30);
          if (pendingReports.length > 0) {
            setTriageLoading(true);
            void apiData<{ suggestions: Record<string, TriageSuggestion> }>("/api/v1/admin/reports/triage", {
              method: "POST",
              body: JSON.stringify({
                reports: pendingReports.map((item) => ({
                  id: item.id,
                  hazard_type: item.hazard_type || item.category,
                  title: item.incident_title || "",
                  description: item.description,
                })),
              }),
            })
              .then((res) => {
                if (res?.suggestions) {
                  setTriageMap((current) => ({ ...current, ...res.suggestions }));
                }
              })
              .catch(() => { /* Rule fallback inside ReportReviewCard remains active. */ })
              .finally(() => setTriageLoading(false));
          }
        } else throw reportResult.reason;
        if (taskResult.status === "fulfilled") setTasks(taskResult.value); else setError("Task review queue could not be loaded.");
        if (noticeResult.status === "fulfilled") setNotices(noticeResult.value); else setError("Notice workflow could not be loaded.");
        if (verifierResult.status === "fulfilled") setVerifiers(verifierResult.value); else setError("Verifier list could not be loaded.");
        if (residentResult.status === "fulfilled") setResidents(residentResult.value); else setError("Notice audience list could not be loaded.");
        if (user.role === "admin" || user.role === "authority") {
          const [sourceResult, auditResult] = await Promise.allSettled([
            apiData<SourceHealth[]>("/api/v1/admin/source-health"),
            apiData<AuditEvent[]>("/api/v1/admin/audit-events"),
          ]);
          if (sourceResult.status === "fulfilled") setSources(sourceResult.value); else setError("Source health is not available.");
          if (auditResult.status === "fulfilled") setAudit(auditResult.value); else setError("Audit history is not available.");
        }
      } else {
        if (!isVerifier(user.role)) throw new ApiError("Verifier access is required.", 403);
        setTasks(await apiData<Task[]>("/api/v1/tasks"));
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "This workflow could not be loaded.");
    } finally { setLoading(false); }
  }, [mode]);

  useEffect(() => { void load(); }, [load]);

  async function post(path: string, body?: unknown) {
    setError("");
    try {
      await apiData(path, { method: "POST", ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
      await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "The action could not be saved."); }
  }

  async function postOrThrow(path: string, body?: unknown) {
    setError("");
    try {
      await apiData(path, { method: "POST", ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
      const decisionMatch = /^\/api\/v1\/admin\/reports\/([^/]+)\/decision$/.exec(path);
      const decision = body && typeof body === "object" && "decision" in body ? (body as { decision?: unknown }).decision : undefined;
      if (decisionMatch && (decision === "verify" || decision === "reject")) {
        const reportId = decisionMatch[1];
        const nextStatus = decision === "verify" ? "verified" : "rejected";
        setReports((current) => current.map((report) => (report.id === reportId ? { ...report, report_status: nextStatus } : report)));
        void load();
      } else {
        await load();
      }
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "The action could not be saved.";
      setError(message);
      throw new Error(message);
    }
  }

  async function removeNotice(id: string) {
    setError("");
    setNotices((current) => current.map((notice) => (notice.id === id ? { ...notice, status: "cancelled" } : notice)));
    try {
      await apiData(`/api/v1/admin/alerts/${id}`, { method: "DELETE" });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not remove notice.");
      await load();
    }
  }

  async function runAgent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAgentBusy(true);
    setError("");
    try {
      setAgentResult(await apiData("/api/v1/admin/agent/run", {
        method: "POST",
        body: JSON.stringify({ objective: agentObjective, locale: profile?.preferred_language || "en-IN" }),
      }));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The workflow agent is unavailable.");
    } finally {
      setAgentBusy(false);
    }
  }

  async function unlockWithPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPasswordBusy(true);
    setPasswordError("");
    try {
      const response = await fetch("/api/v1/admin/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ password: adminPassword }),
      });
      const payload = await response.json().catch(() => null) as { error?: { message?: string } } | null;
      if (!response.ok) throw new Error(payload?.error?.message ?? "Incorrect password.");
      setAdminPassword("");
      setLoading(true);
      await load();
    } catch (cause) {
      setPasswordError(cause instanceof Error ? cause.message : "Could not unlock admin desk.");
    } finally {
      setPasswordBusy(false);
    }
  }

  async function adminSignOut() {
    await Promise.all([
      fetch("/api/v1/admin/session", { method: "DELETE", credentials: "same-origin" }).catch(() => null),
      fetch("/api/auth/sign-out", { method: "POST", credentials: "same-origin" }).catch(() => null),
    ]);
    setProfile(null);
    setReports([]);
    setTasks([]);
    setNotices([]);
    setError("");
  }

  if (loading) return <main className="mx-auto max-w-5xl overflow-x-clip px-4 py-10 text-sm text-muted-foreground">Loading {isAdmin ? "review queues" : "assigned tasks"}…</main>;
  if (!profile || (isAdmin ? !isOperator(profile.role) : !isVerifier(profile.role))) {
    return (
      <main className="mx-auto min-h-svh max-w-md overflow-x-clip px-4 py-10 sm:px-6">
        <Link href="/" className="inline-flex min-h-11 items-center gap-2 text-sm text-muted-foreground"><ArrowLeft className="size-4" />Resident dashboard</Link>
        <Card className="mt-6 rounded-2xl border-border shadow-none">
          <CardContent className="p-6">
            <h1 className="text-2xl font-semibold">{isAdmin ? "Admin access" : profile ? "This view is not available for your role" : "Sign in to continue"}</h1>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              {isAdmin ? "Enter the admin password to view live reports, approve alerts, and buzz connected devices." : error || "Sign in with an account assigned to this workflow."}
            </p>
            {isAdmin ? (
              <form onSubmit={unlockWithPassword} className="mt-5 space-y-3">
                <div className="space-y-2">
                  <Label htmlFor="admin-password">Admin password</Label>
                  <Input
                    id="admin-password"
                    type="password"
                    value={adminPassword}
                    onChange={(event) => setAdminPassword(event.target.value)}
                    placeholder="Enter admin password"
                    autoComplete="current-password"
                    required
                    className="min-h-11"
                  />
                </div>
                {passwordError ? <p role="alert" className="text-sm text-destructive">{passwordError}</p> : null}
                <Button type="submit" disabled={passwordBusy || !adminPassword} className="min-h-11 w-full">
                  {passwordBusy ? "Unlocking…" : "Unlock admin desk"}
                </Button>
              </form>
            ) : (
              <Link href="/sign-in" className={`${buttonVariants()} mt-5 min-h-11`}>Sign in</Link>
            )}
          </CardContent>
        </Card>
      </main>
    );
  }

  const sections = [{ id: "reports", label: "Reports", icon: FileWarning }, { id: "tasks", label: "Tasks", icon: ClipboardCheck }, { id: "notices", label: "Notices", icon: Bell }, { id: "agent", label: "Agent", icon: Bot }, ...(profile.role === "admin" || profile.role === "authority" ? [{ id: "system", label: "System", icon: Activity }] : [])];
  return (
    <div className="flex min-h-svh overflow-x-clip bg-background">
      <aside className="sticky top-0 hidden h-svh w-60 shrink-0 flex-col border-r border-border bg-card px-4 py-6 lg:flex"><Link href="/" className="flex min-h-11 items-center gap-3 px-2"><span className="flex size-9 items-center justify-center rounded-xl bg-primary text-primary-foreground"><ShieldCheck className="size-5" /></span><span><b className="block text-sm">Surakshit SOS</b><small className="text-xs text-muted-foreground">{profile.role} workspace</small></span></Link><nav aria-label="Operations navigation" className="mt-7 space-y-1"><Link href="/" className="flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm text-muted-foreground hover:bg-muted"><ArrowLeft className="size-4" />Resident dashboard</Link><Link href="/verifier" aria-current={!isAdmin ? "page" : undefined} className={`flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm ${!isAdmin ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted"}`}><ShieldCheck className="size-4" />Verifier tasks</Link><Link href="/admin" aria-current={isAdmin ? "page" : undefined} className={`flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm ${isAdmin ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted"}`}><ClipboardCheck className="size-4" />Review desk</Link><Link href="/responder" className="flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm text-muted-foreground hover:bg-muted"><Siren className="size-4" />Police &amp; Fire</Link></nav><Link href="/account" className="mt-auto flex min-h-11 items-center rounded-xl border border-border px-3 text-sm text-muted-foreground hover:bg-muted">Account · {profile.display_name}</Link></aside>
      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-20 border-b border-border bg-card/95 px-4 py-3 backdrop-blur sm:px-6"><div className="mx-auto flex max-w-[1500px] flex-wrap items-center justify-between gap-3"><div className="min-w-0"><p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">Surakshit SOS / {profile.role}</p><h1 className="mt-0.5 text-xl font-semibold tracking-tight sm:text-2xl">{isAdmin ? "Review desk" : "Verifier tasks"}</h1></div><div className="flex flex-wrap items-center gap-2"><Badge variant="outline" className="capitalize">{profile.role}</Badge><Button type="button" variant="outline" className="min-h-11" onClick={() => { void adminSignOut(); }}>Sign out</Button></div></div></header>
        <main className="mx-auto w-full max-w-[1500px] px-4 py-5 pb-28 sm:px-6 sm:pt-7 lg:pb-8">
          {error ? <p role="alert" className="mb-4 break-words rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</p> : null}
          {isAdmin && (profile.role === "admin" || profile.role === "authority") ? <Link href="/admin/source-health" className="mb-4 inline-flex min-h-11 items-center text-sm font-medium text-primary underline-offset-4 hover:underline">View detailed source health</Link> : null}
          {isAdmin ? <>
            <LiveBuzzerPanel onSent={() => { void load(); }} />
            <div className="mt-5 grid gap-3 sm:grid-cols-3"><Metric label="Reports needing review" value={reports.filter((item) => ["submitted", "under_review"].includes(item.report_status)).length} note="Unverified community submissions" /><Metric label="Verifier results" value={tasks.length} note="Awaiting coordinator review" /><Metric label="Notices" value={notices.length} note="Tracked through approval and queue" /></div>
            <nav aria-label="Review desk sections" className="mt-5 grid grid-cols-2 gap-2 rounded-2xl border border-border bg-card p-2 sm:grid-cols-4">{sections.map(({ id, label, icon: Icon }) => <button key={id} type="button" onClick={() => setSection(id)} aria-current={section === id ? "page" : undefined} className={`flex min-h-11 items-center justify-center gap-2 rounded-xl px-3 text-sm font-medium ${section === id ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted"}`}><Icon className="size-4" />{label}</button>)}</nav>
            {section === "reports" ? <section className="mt-5"><h2 className="sr-only">Community reports</h2><div className="grid gap-4 xl:grid-cols-2">{reports.map((report) => <ReportReviewCard key={report.id} report={report} verifiers={verifiers} suggestion={triageMap[report.id]} triageLoading={triageLoading && ["submitted", "under_review"].includes(report.report_status)} onDecision={(body) => postOrThrow(`/api/v1/admin/reports/${report.id}/decision`, body)} />)}{reports.length === 0 ? <Empty title="No community reports" note="New submissions will appear here for human review." /> : null}</div></section> : null}
            {section === "tasks" ? <section className="mt-5 grid gap-4 xl:grid-cols-2">{tasks.map((task) => <TaskReviewCard key={task.id} task={task} onReview={(body) => post(`/api/v1/admin/tasks/${task.id}/review`, body)} />)}{tasks.length === 0 ? <Empty title="No submitted verifier results" note="Assigned checks appear here after a verifier sends an observation." /> : null}</section> : null}
            {section === "notices" ? <section className="mt-5 grid gap-4 xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]"><NoticeComposer residents={residents} onCreate={(body) => post("/api/v1/admin/alerts/drafts", body)} /><div className="space-y-3"><div><h2 className="text-lg font-semibold">Notice workflow</h2><p className="mt-1 text-sm text-muted-foreground">A person must approve every local notice. Test notices cannot be delivered. Click Remove to delete a broadcast from everyone&apos;s screen.</p></div>{notices.map((notice) => <NoticeCard key={notice.id} notice={notice} onAction={(action, reason) => post(`/api/v1/admin/alerts/${notice.id}/${action}`, action === "submit" ? undefined : { reason })} onRemove={() => { void removeNotice(notice.id); }} />)}{notices.length === 0 ? <Empty title="No notice drafts" note="Create a labelled draft to start the review workflow." /> : null}</div></section> : null}
            {section === "agent" ? <section className="mt-5 grid gap-4 xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]"><Card className="h-fit rounded-2xl border-border shadow-none"><CardContent className="p-4 sm:p-5"><h2 className="text-lg font-semibold">Workflow assistant</h2><p className="mt-1 text-sm leading-6 text-muted-foreground">The server agent can propose a human verifier task from approved evidence. It cannot verify reports, approve notices, or send alerts. Notice drafts stay unavailable until trusted target-area geometry is configured.</p><form className="mt-4 space-y-3" onSubmit={runAgent}><div className="space-y-2"><Label htmlFor="agent-objective">What should the agent review?</Label><Textarea id="agent-objective" value={agentObjective} onChange={(event) => setAgentObjective(event.target.value)} minLength={8} maxLength={2000} required className="min-h-28" /></div><Button disabled={agentBusy || agentObjective.trim().length < 8} className="min-h-11 w-full sm:w-auto"><Bot className="size-4" />{agentBusy ? "Reviewing evidence…" : "Run workflow assistant"}</Button></form></CardContent></Card><Card className="rounded-2xl border-border shadow-none"><CardContent className="p-4 sm:p-5"><h2 className="font-semibold">Agent result</h2>{agentResult ? <><Badge variant="outline" className="mt-3 capitalize">{agentResult.state.replaceAll("_", " ")}</Badge><p className="mt-3 text-sm leading-6">{agentResult.summary}</p><div className="mt-4 divide-y divide-border">{agentResult.actions.map((action) => <div key={action.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"><span>{action.kind.replaceAll("_", " ")}</span><Badge variant="outline" className="capitalize">{action.status}</Badge><code className="w-full break-all text-xs text-muted-foreground">{action.id}</code></div>)}</div>{agentResult.actions.some((action) => action.kind === "verification_task") ? <Link href="/verifier" className={`${buttonVariants({ variant: "outline" })} mt-3 min-h-11`}>Open verifier task workspace</Link> : null}</> : <p className="mt-3 text-sm leading-6 text-muted-foreground">Run the assistant to see its summary and any human review actions here. OpenRouter credentials and a current guidance review-age setting are required.</p>}</CardContent></Card></section> : null}
            {section === "system" ? <section className="mt-5 grid gap-4 xl:grid-cols-2"><Card className="min-w-0 rounded-2xl shadow-none"><CardContent className="min-w-0 p-4 sm:p-5"><h2 className="font-semibold">Source health</h2><div className="mt-3 divide-y divide-border">{sources.map((source) => <div key={source.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><div className="min-w-0"><div className="break-words text-sm font-medium">{source.name}</div><div className="break-words text-xs text-muted-foreground">{source.source_type} · last success {formatDate(source.last_success_at)}</div></div><Badge variant="outline" className="shrink-0 capitalize">{source.enabled ? source.health_status : "disabled"}</Badge></div>)}{sources.length === 0 ? <p className="py-3 text-sm text-muted-foreground">No configured source records.</p> : null}</div></CardContent></Card><Card className="min-w-0 rounded-2xl shadow-none"><CardContent className="min-w-0 p-4 sm:p-5"><h2 className="font-semibold">Audit trail</h2><div className="mt-3 divide-y divide-border">{audit.slice(0, 30).map((event) => <div key={event.id} className="min-w-0 py-3"><div className="flex flex-wrap justify-between gap-2"><span className="break-words text-sm font-medium">{event.action.replaceAll(".", " · ")}</span><span className="text-xs text-muted-foreground">{formatDate(event.created_at)}</span></div><p className="mt-1 break-all text-xs text-muted-foreground">{event.actor_type} · {event.entity_type} · {event.entity_id}</p>{event.reason ? <p className="mt-1 break-words text-sm">{event.reason}</p> : null}</div>)}{audit.length === 0 ? <p className="py-3 text-sm text-muted-foreground">No audit events yet.</p> : null}</div></CardContent></Card></section> : null}
          </> : <section className="mt-4 space-y-4">
            {isOperator(profile.role) ? <TeamTaskComposer onCreated={load} /> : null}
            <div className="grid gap-4 lg:grid-cols-2">
              {tasks.map((task) => <VerifierTaskCard key={task.id} task={task} currentUserId={profile.id} canAct={task.assigned_to === profile.id || isOperator(profile.role) || Boolean(task.assigned_role)} onAccept={() => post(`/api/v1/tasks/${task.id}/accept`, {})} onSubmit={(body) => post(`/api/v1/tasks/${task.id}/response`, body)} />)}
              {tasks.length === 0 ? <Empty title="No assigned tasks" note="Assign a task to Police, Fire, or Ambulance using the form above." /> : null}
            </div>
          </section>}
        </main>
        <nav aria-label="Quick navigation" className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-border bg-card/95 px-1 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2 backdrop-blur lg:hidden"><Link href="/" className="flex min-h-11 min-w-0 flex-col items-center justify-center gap-0.5 px-1 whitespace-nowrap text-[0.7rem] leading-tight text-muted-foreground"><ArrowLeft className="size-4 shrink-0" />Resident</Link><Link href="/verifier" className="flex min-h-11 min-w-0 flex-col items-center justify-center gap-0.5 px-1 whitespace-nowrap text-[0.7rem] leading-tight text-muted-foreground"><ShieldCheck className="size-4 shrink-0" />Verifier</Link><Link href="/admin" className="flex min-h-11 min-w-0 flex-col items-center justify-center gap-0.5 px-1 whitespace-nowrap text-[0.7rem] leading-tight text-muted-foreground"><ClipboardCheck className="size-4 shrink-0" />Review</Link><Link href="/responder" className="flex min-h-11 min-w-0 flex-col items-center justify-center gap-0.5 px-1 text-center whitespace-nowrap text-[0.7rem] leading-tight text-muted-foreground"><Siren className="size-4 shrink-0" />Police &amp; Fire</Link></nav>
      </div>
    </div>
  );
}

function LiveBuzzerPanel({ onSent }: { onSent: () => void | Promise<void> }) {
  const [title, setTitle] = useState("");
  const [hazardType, setHazardType] = useState("fire");
  const [severity, setSeverity] = useState("critical");
  const [audience, setAudience] = useState<"everyone" | "police_and_fire" | "police" | "fire">("everyone");
  const [area, setArea] = useState("");
  const [message, setMessage] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");

  async function trigger(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setStatus("");
    setError("");
    try {
      const result = await apiData<{
        notice_id: string;
        link: string;
        registered_accounts: number;
        audience: string;
        push_configured?: boolean;
        push_subscribers?: number;
      }>("/api/v1/admin/buzzer", {
        method: "POST",
        body: JSON.stringify({
          title: title.trim(),
          message: message.trim(),
          hazard_type: hazardType,
          severity,
          audience,
          ...(area.trim() ? { area: area.trim() } : {}),
          ...(sourceUrl.trim() ? { source_url: sourceUrl.trim() } : {}),
        }),
      });
      const pushNote = result.push_configured === false
        ? " Note: server push keys are incomplete — only open tabs will alert."
        : typeof result.push_subscribers === "number"
          ? result.push_subscribers > 0
            ? ` Background phone push queued for ${result.push_subscribers} device${result.push_subscribers === 1 ? "" : "s"}.`
            : " Note: 0 devices have registered for background push yet (open Surakshit SOS and click Enable device alerts on each phone)."
          : "";
      const statusByAudience: Record<string, string> = {
        everyone: `Live buzzer broadcast sent! Open devices will buzz instantly with details and link (${result.link}).${pushNote}`,
        police_and_fire: `Dispatch sent to Police & Fire only. They can view it immediately in the responder desk (${result.link}).`,
        police: `Dispatch sent to Police only. It is queued for the Police desk (${result.link}).`,
        fire: `Dispatch sent to Fire Dept only. It is queued for the Fire Dept desk (${result.link}).`,
      };
      setStatus(statusByAudience[result.audience] ?? statusByAudience.everyone);
      setTitle("");
      setArea("");
      setMessage("");
      setSourceUrl("");
      void onSent();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not trigger live buzzer.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="min-w-0 rounded-2xl border-destructive/30 bg-destructive/5 shadow-none">
      <CardContent className="min-w-0 p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-destructive text-white">
              <BellRing aria-hidden="true" className="size-5" />
            </span>
            <div className="min-w-0">
              <h2 className="break-words text-lg font-semibold">Live emergency buzzer broadcast</h2>
              <p className="mt-1 break-words text-sm leading-6 text-muted-foreground">
                Broadcasts the 12-second buzzer and notification to every connected device plus Police &amp; Fire, or sends a targeted dispatch directly to Police and Fire desks.
              </p>
            </div>
          </div>
        </div>
        <form onSubmit={trigger} className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="min-w-0 space-y-1.5 sm:col-span-2">
            <Label htmlFor="buzzer-title">Alert headline</Label>
            <Input id="buzzer-title" value={title} onChange={(e) => setTitle(e.target.value)} minLength={3} maxLength={200} placeholder="Example: Fire reported near Market Road" required className="min-h-11 w-full min-w-0 bg-background text-base sm:text-sm" />
          </div>
          <div className="min-w-0 space-y-1.5">
            <Label htmlFor="buzzer-hazard">Hazard</Label>
            <select id="buzzer-hazard" value={hazardType} onChange={(e) => setHazardType(e.target.value)} className="min-h-11 w-full min-w-0 rounded-xl border border-input bg-background px-3 text-base sm:text-sm">
              <option value="fire">Fire</option>
              <option value="flood">Flash flood</option>
              <option value="heatwave">Heatwave</option>
              <option value="air_quality">Severe AQI</option>
              <option value="water_shortage">Water shortage</option>
              <option value="weather">Severe weather</option>
              <option value="public_safety">Public safety</option>
              <option value="traffic">Traffic / road closure</option>
              <option value="emergency">General emergency</option>
            </select>
          </div>
          <div className="min-w-0 space-y-1.5">
            <Label htmlFor="buzzer-severity">Severity</Label>
            <select id="buzzer-severity" value={severity} onChange={(e) => setSeverity(e.target.value)} className="min-h-11 w-full min-w-0 rounded-xl border border-input bg-background px-3 text-base sm:text-sm">
              <option value="critical">Critical</option>
              <option value="high">High</option>
              <option value="moderate">Moderate</option>
            </select>
          </div>
          <div className="min-w-0 space-y-1.5">
            <Label htmlFor="buzzer-audience">Audience</Label>
            <select id="buzzer-audience" value={audience} onChange={(e) => setAudience(e.target.value as "everyone" | "police_and_fire" | "police" | "fire")} className="min-h-11 w-full min-w-0 rounded-xl border border-input bg-background px-3 text-base sm:text-sm">
              <option value="everyone">Everyone + Police &amp; Fire</option>
              <option value="police_and_fire">Police &amp; Fire only</option>
              <option value="police">Police only</option>
              <option value="fire">Fire Dept only</option>
            </select>
          </div>
          <div className="min-w-0 space-y-1.5">
            <Label htmlFor="buzzer-area">Affected area</Label>
            <Input id="buzzer-area" value={area} onChange={(e) => setArea(e.target.value)} maxLength={200} placeholder="Example: South Delhi, Sector 5" className="min-h-11 w-full min-w-0 bg-background text-base sm:text-sm" />
          </div>
          <div className="min-w-0 space-y-1.5 sm:col-span-2">
            <Label htmlFor="buzzer-link">Link shown in notification (optional)</Label>
            <Input id="buzzer-link" type="url" value={sourceUrl} onChange={(e) => setSourceUrl(e.target.value)} maxLength={2048} placeholder="https://... (defaults to Surakshit SOS dashboard)" className="min-h-11 w-full min-w-0 bg-background text-base sm:text-sm" />
          </div>
          <div className="min-w-0 space-y-1.5 sm:col-span-2 lg:col-span-4">
            <Label htmlFor="buzzer-message">Details &amp; safety instructions</Label>
            <Textarea id="buzzer-message" value={message} onChange={(e) => setMessage(e.target.value)} minLength={5} maxLength={3000} required placeholder="Describe what happened, who is affected, and the exact steps people should take right now." className="min-h-24 w-full min-w-0 bg-background text-base sm:text-sm" />
          </div>
          <div className="flex min-w-0 flex-wrap items-center gap-3 sm:col-span-2 lg:col-span-4">
            <Button type="submit" variant="destructive" disabled={busy || title.trim().length < 3 || message.trim().length < 5} className="min-h-11 w-full gap-2 px-5 sm:w-auto">
              <BellRing aria-hidden="true" className="size-4 shrink-0" />
              {busy
                ? (audience === "everyone" ? "Broadcasting…" : "Sending dispatch…")
                : (audience === "everyone" ? "Turn on buzzer & alert everyone" : "Send dispatch to Police / Fire")}
            </Button>
            {status ? <p role="status" className="min-w-0 break-words text-sm font-medium text-emerald-800">{status}</p> : null}
            {error ? <p role="alert" className="min-w-0 break-words text-sm text-destructive">{error}</p> : null}
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

function Metric({ label, value, note }: { label: string; value: number; note: string }) { return <Card className="rounded-2xl border-border shadow-none"><CardContent className="p-4 sm:p-5"><div className="text-xs font-medium text-muted-foreground">{label}</div><div className="mt-1 text-2xl font-semibold">{value}</div><div className="mt-1 text-xs text-muted-foreground">{note}</div></CardContent></Card>; }
function Empty({ title, note }: { title: string; note: string }) { return <Card className="rounded-2xl border-dashed shadow-none"><CardContent className="p-5"><h3 className="text-sm font-semibold">{title}</h3><p className="mt-1 text-sm text-muted-foreground">{note}</p></CardContent></Card>; }

function departmentMeta(department: "police" | "fire" | "ambulance") {
  if (department === "fire") return { label: "Fire", badgeClass: "border-orange-200 bg-orange-50 text-orange-800" };
  if (department === "ambulance") return { label: "Ambulance", badgeClass: "border-emerald-200 bg-emerald-50 text-emerald-800" };
  return { label: "Police", badgeClass: "border-blue-200 bg-blue-50 text-blue-800" };
}

function ReportReviewCard({ report, verifiers, suggestion, triageLoading, onDecision }: { report: Report; verifiers: Verifier[]; suggestion?: TriageSuggestion; triageLoading?: boolean; onDecision: (body: { decision: string; reason: string; assignee_id?: string; assigned_role?: string }) => Promise<void> | void }) {
  const [reason, setReason] = useState("");
  const [assignee, setAssignee] = useState("");
  const [userPickedAssignee, setUserPickedAssignee] = useState(false);
  const [busy, setBusy] = useState(false);
  const [assignError, setAssignError] = useState("");
  const alreadyVerified = report.report_status === "verified";
  const alreadyRejected = report.report_status === "rejected";
  const needsNote = reason.trim().length < 3;

  useEffect(() => {
    if (!alreadyVerified && !alreadyRejected && suggestion && !userPickedAssignee) {
      setAssignee(`role:${suggestion.department}`);
    }
  }, [alreadyRejected, alreadyVerified, suggestion, userPickedAssignee]);

  async function decide(decision: "verify" | "reject" | "assign") {
    if (needsNote) {
      setAssignError("Enter a review note (at least 3 characters) first.");
      return;
    }
    if (decision === "assign" && !assignee) {
      setAssignError("Select Police, Fire, Ambulance, or a verifier before assigning.");
      return;
    }
    setAssignError("");
    setBusy(true);
    try {
      const isRole = assignee.startsWith("role:");
      await onDecision({
        decision,
        reason: reason.trim(),
        ...(decision === "assign"
          ? isRole
            ? { assigned_role: assignee.slice(5) }
            : { assignee_id: assignee }
          : {}),
      });
    } catch (cause) {
      setAssignError(cause instanceof Error ? cause.message : "Action could not be completed.");
    } finally {
      setBusy(false);
    }
  }
  const badgeLabel = alreadyVerified ? "Verified" : alreadyRejected ? "Rejected" : report.report_status.replaceAll("_", " ");
  const suggestedMeta = suggestion ? departmentMeta(suggestion.department) : null;
  return <Card className="min-w-0 rounded-2xl border-border shadow-none"><CardContent className="min-w-0 p-4 sm:p-5"><div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0 flex-1"><p className="break-words text-xs font-semibold uppercase tracking-wide text-muted-foreground">{report.hazard_type.replaceAll("_", " ")} · {report.report_status.replaceAll("_", " ")}</p><h3 className="mt-1 break-words text-base font-semibold">{report.incident_title || "Community report"}</h3></div><Badge variant="outline" className="shrink-0 capitalize">{badgeLabel}</Badge></div><p className="mt-3 whitespace-pre-wrap break-words text-sm leading-6">{report.description}</p><p className="mt-3 break-words text-xs text-muted-foreground">Submitted {formatDate(report.submitted_at)} · observed {formatDate(report.observed_at)}{report.latitude != null && report.longitude != null ? ` · ${Number(report.latitude).toFixed(4)}, ${Number(report.longitude).toFixed(4)}` : ""}</p><p className="mt-2 break-words text-xs leading-5 text-muted-foreground">Approving verifies this report, adds it to Alerts &amp; reports, and buzzes all live devices with its headline and link.</p><div className="mt-4 space-y-2"><Label htmlFor={`reason-${report.id}`}>Review note</Label><Textarea id={`reason-${report.id}`} value={reason} onChange={(event) => { setReason(event.target.value); if (event.target.value.trim().length >= 3) setAssignError(""); }} className="min-h-20 w-full min-w-0 text-base sm:text-sm" placeholder="Record why you verified, rejected, or assigned this report (at least 3 characters)." /></div>{!alreadyVerified && !alreadyRejected && suggestedMeta ? <div className="mt-3 flex flex-wrap items-center gap-2 text-xs"><span className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-semibold ${suggestedMeta.badgeClass}`}><Bot aria-hidden="true" className="size-3.5" />{suggestion?.source === "llm" ? "AI routed:" : "Suggested:"} {suggestedMeta.label}</span><span className="text-muted-foreground">{suggestion?.reason}</span></div> : !alreadyVerified && !alreadyRejected && triageLoading ? <p className="mt-3 flex items-center gap-1.5 text-xs text-muted-foreground"><Bot aria-hidden="true" className="size-3.5" />Analyzing report context for best department…</p> : null}{!alreadyVerified && !alreadyRejected && needsNote ? <p className="mt-2 text-xs text-muted-foreground">Type at least 3 characters in the review note above to enable the buttons.</p> : null}<div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_auto_auto_auto]"><select aria-label="Assign team or verifier" value={assignee} onChange={(event) => { setUserPickedAssignee(true); setAssignee(event.target.value); if (event.target.value) setAssignError(""); }} className="min-h-11 w-full min-w-0 rounded-xl border border-input bg-background px-3 text-base sm:text-sm"><option value="">Assign to team / verifier…</option><optgroup label="Emergency teams"><option value="role:police">Police{suggestion?.department === "police" ? " (Recommended)" : ""}</option><option value="role:fire">Fire{suggestion?.department === "fire" ? " (Recommended)" : ""}</option><option value="role:ambulance">Ambulance{suggestion?.department === "ambulance" ? " (Recommended)" : ""}</option></optgroup>{verifiers.length ? <optgroup label="Verifiers">{verifiers.map((person) => <option key={person.id} value={person.id}>{person.display_name} · {person.email}</option>)}</optgroup> : null}</select><Button variant="outline" className="min-h-11 w-full sm:w-auto" disabled={busy || needsNote || alreadyVerified} onClick={() => { void decide("assign"); }}>Assign</Button><Button className="min-h-11 w-full sm:w-auto" disabled={busy || needsNote || alreadyVerified || alreadyRejected} onClick={() => { void decide("verify"); }}>{alreadyVerified ? "Approved" : busy ? "Approving…" : "Approve & alert all"}</Button><Button variant="ghost" className="min-h-11 w-full sm:w-auto" disabled={busy || needsNote || alreadyRejected} onClick={() => { void decide("reject"); }}>{alreadyRejected ? "Rejected" : "Reject"}</Button></div>{assignError ? <p role="alert" className="mt-2 break-words text-sm text-destructive">{assignError}</p> : null}</CardContent></Card>;
}

function TaskReviewCard({ task, onReview }: { task: Task; onReview: (body: { decision: string; reason: string }) => void }) {
  const [reason, setReason] = useState("");
  const [decision, setDecision] = useState("confirmed");
  return <Card className="min-w-0 rounded-2xl border-border shadow-none"><CardContent className="min-w-0 p-4 sm:p-5"><div className="flex flex-wrap items-center justify-between gap-3"><h3 className="font-semibold">Verification result</h3><Badge variant="outline">Submitted</Badge></div><p className="mt-3 break-words text-sm font-medium">{task.prompt}</p><p className="mt-2 break-words text-sm leading-6 text-muted-foreground">{task.response?.outcome || "No outcome text"}</p>{task.response?.note ? <p className="mt-2 break-words text-sm text-muted-foreground">Verifier note: {task.response.note}</p> : null}<p className="mt-2 text-xs text-muted-foreground">Submitted {formatDate(task.submitted_at)}</p><div className="mt-4 grid gap-3 sm:grid-cols-2"><div className="space-y-2"><Label htmlFor={`decision-${task.id}`}>Review decision</Label><select id={`decision-${task.id}`} value={decision} onChange={(event) => setDecision(event.target.value)} className="min-h-11 w-full rounded-xl border border-input bg-background px-3 text-base sm:text-sm"><option value="confirmed">Confirmed</option><option value="not_confirmed">Not confirmed</option><option value="conflicting">Conflicting evidence</option><option value="unable_to_check">Unable to check</option></select></div><div className="space-y-2"><Label htmlFor={`task-reason-${task.id}`}>Reason</Label><Input id={`task-reason-${task.id}`} value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Required audit reason" className="min-h-11 text-base sm:text-sm" /></div></div><Button className="mt-3 min-h-11 w-full sm:w-auto" disabled={reason.trim().length < 3} onClick={() => onReview({ decision, reason: reason.trim() })}>Save human review</Button></CardContent></Card>;
}

function TeamTaskComposer({ onCreated }: { onCreated: () => Promise<void> }) {
  const [role, setRole] = useState<"police" | "fire" | "ambulance">("police");
  const [prompt, setPrompt] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (prompt.trim().length < 5) return;
    setBusy(true);
    setStatus("");
    setError("");
    try {
      await apiData("/api/v1/tasks", {
        method: "POST",
        body: JSON.stringify({ assigned_role: role, prompt: prompt.trim(), task_type: "field_dispatch" }),
      });
      setStatus(`Task assigned to ${role === "police" ? "Police" : role === "fire" ? "Fire" : "Ambulance"}.`);
      setPrompt("");
      await onCreated();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Task could not be assigned.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="rounded-2xl border-border shadow-none">
      <CardContent className="p-4 sm:p-5">
        <h2 className="text-lg font-semibold">Assign task to emergency team</h2>
        <p className="mt-1 text-sm text-muted-foreground">Dispatch a verification or response task directly to Police, Fire, or Ambulance.</p>
        <form onSubmit={submit} className="mt-4 grid gap-3 sm:grid-cols-[200px_minmax(0,1fr)_auto]">
          <div className="space-y-1.5">
            <Label htmlFor="task-team-role">Team</Label>
            <select
              id="task-team-role"
              value={role}
              onChange={(event) => setRole(event.target.value as "police" | "fire" | "ambulance")}
              className="min-h-11 w-full rounded-xl border border-input bg-background px-3 text-sm"
            >
              <option value="police">Police</option>
              <option value="fire">Fire</option>
              <option value="ambulance">Ambulance</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="task-team-prompt">Task instructions</Label>
            <Input
              id="task-team-prompt"
              value={prompt}
              onChange={(event) => setPrompt(event.target.value)}
              minLength={5}
              maxLength={1000}
              required
              placeholder="Example: Verify road closure and assist traffic at Sector 5 gate"
              className="min-h-11"
            />
          </div>
          <div className="flex items-end">
            <Button type="submit" disabled={busy || prompt.trim().length < 5} className="min-h-11 w-full sm:w-auto">
              {busy ? "Assigning…" : "Assign task"}
            </Button>
          </div>
        </form>
        {status ? <p role="status" className="mt-2 text-sm font-medium text-emerald-800">{status}</p> : null}
        {error ? <p role="alert" className="mt-2 text-sm text-destructive">{error}</p> : null}
      </CardContent>
    </Card>
  );
}

function VerifierTaskCard({ task, currentUserId, canAct, onAccept, onSubmit }: { task: Task; currentUserId: string; canAct: boolean; onAccept: () => void; onSubmit: (body: { outcome: string; observed_at: string; note?: string }) => void }) {
  const [outcome, setOutcome] = useState("available");
  const [note, setNote] = useState("");
  const [observedAt, setObservedAt] = useState(() => {
    const now = new Date();
    return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
  });
  const allowed = canAct || task.assigned_to === currentUserId;
  const teamLabel = task.assigned_role === "police" ? "Police" : task.assigned_role === "fire" ? "Fire" : task.assigned_role === "ambulance" ? "Ambulance" : null;
  const teamClass = task.assigned_role === "police"
    ? "border-blue-300 bg-blue-50 text-blue-900"
    : task.assigned_role === "fire"
      ? "border-rose-300 bg-rose-50 text-rose-900"
      : task.assigned_role === "ambulance"
        ? "border-emerald-300 bg-emerald-50 text-emerald-900"
        : "";
  return <Card className="rounded-2xl border-border shadow-none"><CardContent className="p-4 sm:p-5"><div className="flex flex-wrap items-center justify-between gap-3"><div className="flex flex-wrap items-center gap-2"><span className="text-xs font-semibold uppercase tracking-wide text-primary">{task.task_type.replaceAll("_", " ")}</span>{teamLabel ? <Badge variant="outline" className={teamClass}>{teamLabel}</Badge> : null}</div><Badge variant="outline" className="capitalize">{task.status}</Badge></div><h2 className="mt-3 text-lg font-semibold">{task.prompt}</h2><p className="mt-2 text-xs text-muted-foreground">Due {formatDate(task.due_at)}</p>{task.status === "open" && allowed ? <Button className="mt-5 min-h-11 w-full sm:w-auto" onClick={onAccept}>Accept task</Button> : null}{task.status === "accepted" && allowed ? <form className="mt-5 space-y-4" onSubmit={(event) => { event.preventDefault(); onSubmit({ outcome, observed_at: new Date(observedAt).toISOString(), ...(note.trim() ? { note: note.trim() } : {}) }); }}><div className="space-y-2"><Label htmlFor={`outcome-${task.id}`}>What did you observe?</Label><select id={`outcome-${task.id}`} value={outcome} onChange={(event) => setOutcome(event.target.value)} className="min-h-11 w-full rounded-xl border border-input bg-background px-3 text-sm"><option value="available">Available</option><option value="unavailable">Unavailable</option><option value="limited">Limited availability</option><option value="unable_to_verify">Unable to verify</option></select></div><div className="space-y-2"><Label htmlFor={`observed-${task.id}`}>Observed at</Label><Input id={`observed-${task.id}`} type="datetime-local" value={observedAt} onChange={(event) => setObservedAt(event.target.value)} required /></div><div className="space-y-2"><Label htmlFor={`note-${task.id}`}>Evidence note</Label><Textarea id={`note-${task.id}`} value={note} onChange={(event) => setNote(event.target.value)} placeholder="Describe the check. Do not include private personal information." className="min-h-24" /></div><Button className="min-h-11 w-full sm:w-auto">Submit result for coordinator review</Button><p className="text-xs text-muted-foreground">Your observation is not published automatically. A coordinator reviews it first.</p></form> : null}{task.status === "submitted" ? <p className="mt-4 rounded-xl border border-border bg-muted/50 p-3 text-sm text-muted-foreground">Submitted for coordinator review. It does not change public information until reviewed.</p> : null}{task.status === "reviewed" ? <p className="mt-4 rounded-xl border border-border bg-muted/50 p-3 text-sm">Coordinator review is complete: {task.response?.outcome}</p> : null}</CardContent></Card>;
}

function NoticeComposer({ residents, onCreate }: { residents: Resident[]; onCreate: (body: unknown) => void }) {
  const [audience, setAudience] = useState<string[]>([]);
  const [isTest, setIsTest] = useState(true);
  const allSelected = residents.length > 0 && audience.length === residents.length;
  function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    onCreate({
      notice_type: String(form.get("noticeType")),
      language: String(form.get("language")),
      title: String(form.get("title")),
      body: String(form.get("body")),
      source_url: String(form.get("sourceUrl")),
      is_test: isTest,
      target_user_ids: audience,
      source_summary: [],
    });
    event.currentTarget.reset();
    setAudience([]);
  }

  return (
    <Card className="h-fit rounded-2xl border-border shadow-none">
      <CardContent className="p-4 sm:p-5">
        <h2 className="text-lg font-semibold">Create notice draft</h2>
        <p className="mt-1 text-sm leading-6 text-muted-foreground">Describe what happened, add the official source, and choose recipients. A coordinator must approve the notice before it is queued.</p>
        <form className="mt-4 space-y-4" onSubmit={create}>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2"><Label htmlFor="notice-type">Notice type</Label><Input id="notice-type" name="noticeType" defaultValue="disaster_warning" maxLength={64} required /></div>
            <div className="space-y-2"><Label htmlFor="notice-language">Language</Label><select id="notice-language" name="language" defaultValue="en-IN" className="min-h-11 w-full rounded-xl border border-input bg-background px-3 text-sm"><option value="en-IN">English</option><option value="hi-IN">Hindi</option><option value="mr-IN">Marathi</option></select></div>
          </div>
          <div className="space-y-2"><Label htmlFor="notice-title">Disaster or risk</Label><Input id="notice-title" name="title" minLength={3} maxLength={200} placeholder="Example: Flash flood warning for…" required /></div>
          <div className="space-y-2"><Label htmlFor="notice-body">What happened and what should residents do?</Label><Textarea id="notice-body" name="body" minLength={5} maxLength={5000} className="min-h-28" placeholder="Include the affected area, time, practical safety steps, and when the information was issued." required /></div>
          <div className="space-y-2"><Label htmlFor="notice-source">Official information link</Label><Input id="notice-source" name="sourceUrl" type="url" inputMode="url" placeholder="https://…" required maxLength={2048} /><p className="text-xs leading-5 text-muted-foreground">Use the government or responsible agency page that confirms this notice.</p></div>
          <div className="space-y-2">
            <Label htmlFor="notice-audience">Resident audience ({audience.length} selected)</Label>
            <label className="flex min-h-11 items-center gap-3 rounded-xl border border-border px-3 text-sm"><input type="checkbox" checked={allSelected} onChange={(event) => setAudience(event.target.checked ? residents.map((person) => person.id) : [])} className="size-4 accent-[var(--primary)]" />Notify all {residents.length} active residents</label>
            <select id="notice-audience" multiple size={Math.min(5, Math.max(3, residents.length))} value={audience} onChange={(event) => setAudience(Array.from(event.target.selectedOptions, (option) => option.value))} className="min-h-28 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm">{residents.map((person) => <option key={person.id} value={person.id}>{person.display_name} · {person.preferred_language}</option>)}</select>
            {residents.length === 0 ? <p className="text-xs text-muted-foreground">No resident accounts found. Create a resident account before targeting a notice.</p> : null}
          </div>
          <label className="flex min-h-11 items-start gap-3 rounded-xl border border-border p-3 text-sm"><input type="checkbox" checked={isTest} onChange={(event) => setIsTest(event.target.checked)} className="mt-0.5 size-4 accent-[var(--primary)]" /><span>Mark as test notice<small className="mt-1 block text-xs leading-5 text-muted-foreground">Test notices are blocked from the delivery queue.</small></span></label>
          <Button className="min-h-11 w-full" disabled={!audience.length}>Save draft for review</Button>
        </form>
      </CardContent>
    </Card>
  );
}

function NoticeCard({ notice, onAction, onRemove }: { notice: Notice; onAction: (action: string, reason?: string) => void; onRemove: () => void }) {
  const [reason, setReason] = useState("");
  const active = ["draft", "pending_approval", "approved", "queued", "published"].includes(notice.status);
  const source = notice.source_summary?.find((item) => typeof item.source_url === "string" && /^https?:\/\//i.test(item.source_url));
  return <Card className="min-w-0 rounded-2xl border-border shadow-none"><CardContent className="min-w-0 p-4"><div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0 flex-1"><h3 className="break-words font-semibold">{notice.title}</h3><p className="mt-1 break-words text-xs text-muted-foreground">{notice.language} · {notice.target_count} recipients · created {formatDate(notice.created_at)}</p></div><div className="flex flex-wrap items-center gap-2"><Badge variant="outline" className="capitalize">{notice.is_test ? "test · " : ""}{notice.status.replaceAll("_", " ")}</Badge>{notice.status !== "cancelled" ? <Button type="button" variant="destructive" size="sm" className="min-h-11 sm:min-h-9" onClick={onRemove}>Remove</Button> : null}</div></div><p className="mt-3 whitespace-pre-wrap break-words text-sm leading-6 text-muted-foreground">{notice.body}</p>{source ? <a href={source.source_url} target="_blank" rel="noreferrer" className="mt-3 inline-flex min-h-11 max-w-full items-center break-all text-sm font-semibold text-primary underline underline-offset-4 sm:min-h-9">{source.title || "Official information source"}</a> : null}<div className="mt-4 space-y-2"><Label htmlFor={`notice-reason-${notice.id}`}>Decision reason</Label><Input id={`notice-reason-${notice.id}`} value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Required for approve, reject, queue, or cancel" className="min-h-11 w-full min-w-0 text-base sm:text-sm" /></div><div className="mt-3 flex flex-wrap gap-2">{notice.status === "draft" ? <Button className="min-h-11 w-full sm:w-auto" onClick={() => onAction("submit")}>Submit for approval</Button> : null}{notice.status === "pending_approval" ? <><Button className="min-h-11 flex-1 sm:flex-none" disabled={reason.trim().length < 3} onClick={() => onAction("approve", reason)}>Approve</Button><Button variant="outline" className="min-h-11 flex-1 sm:flex-none" disabled={reason.trim().length < 3} onClick={() => onAction("reject", reason)}>Reject</Button></> : null}{notice.status === "approved" && !notice.is_test ? <Button className="min-h-11 w-full sm:w-auto" disabled={reason.trim().length < 3 || notice.target_count === 0} onClick={() => onAction("queue", reason)}>Queue for delivery</Button> : null}{active ? <Button variant="ghost" className="min-h-11 w-full sm:w-auto" disabled={reason.trim().length < 3} onClick={() => onAction("cancel", reason)}>Cancel notice</Button> : null}</div>{notice.status === "queued" ? <p className="mt-3 break-words text-xs leading-5 text-muted-foreground">In-app notices are available to selected residents. Browser push needs resident opt-in, VAPID configuration, and the private delivery worker.</p> : null}{notice.is_test && notice.status === "approved" ? <p className="mt-2 break-words text-xs text-muted-foreground">Server policy prevents test notices from being queued.</p> : null}</CardContent></Card>;
}
