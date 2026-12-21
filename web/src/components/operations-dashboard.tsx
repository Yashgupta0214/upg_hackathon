"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowLeft, ClipboardCheck, ShieldCheck } from "lucide-react";
import { demoAreas } from "@/lib/demo-data";
import { TrustBadge } from "@/components/safe-ui";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

type OperationsMode = "admin" | "verifier";

const sampleArea = demoAreas["north-maharashtra"];
const sampleReport = sampleArea.alerts.find((alert) => alert.category === "community")!;
const sampleResource = sampleArea.resources.find((resource) => resource.availability === "Needs recheck")!;

export function OperationsDashboard({ mode }: { mode: OperationsMode }) {
  const isAdmin = mode === "admin";
  const [decision, setDecision] = useState<"Pending review" | "Marked verified · demo" | "Rejected · demo">("Pending review");
  const [response, setResponse] = useState("available");
  const [notes, setNotes] = useState("");
  const [saved, setSaved] = useState(false);

  function submitResponse(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaved(true);
  }

  return (
    <div className="flex min-h-svh w-full bg-background">
      <aside className="sticky top-0 hidden h-svh w-[268px] shrink-0 flex-col border-r border-border bg-card px-5 py-6 xl:flex">
          <Link href="/" className="flex items-center gap-3 rounded-lg focus-visible:outline-2 focus-visible:outline-ring">
          <span className="flex size-10 items-center justify-center rounded-xl bg-primary text-primary-foreground"><ShieldCheck aria-hidden="true" className="size-5" /></span>
          <span><span className="block font-semibold">SafeSOS</span><span className="block text-xs text-muted-foreground">Operations demo</span></span>
          </Link>
        <nav aria-label="Operations navigation" className="mt-10 space-y-1">
          <Link href="/" className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground"><ArrowLeft aria-hidden="true" className="size-4" />Resident dashboard</Link>
          <Link href="/admin" aria-current={isAdmin ? "page" : undefined} className={`flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium ${isAdmin ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground"}`}><ClipboardCheck aria-hidden="true" className="size-4" />Review queue</Link>
          <Link href="/verifier" aria-current={!isAdmin ? "page" : undefined} className={`flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium ${!isAdmin ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground"}`}><ShieldCheck aria-hidden="true" className="size-4" />Verifier tasks</Link>
        </nav>
        <div className="mt-auto rounded-2xl border border-border bg-secondary/50 p-4 text-xs leading-5 text-muted-foreground">
          Preview actions stay in this browser. Role checks and audit records require the server workflow.
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        <header className="border-b border-border bg-card px-4 py-4 sm:px-7">
          <div className="mx-auto flex max-w-[1500px] items-center justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">SafeSOS / operations</p>
              <h1 className="mt-1 text-xl font-semibold tracking-[-0.03em] sm:text-2xl">{isAdmin ? "Review queue" : "Verifier tasks"}</h1>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2">
              <Badge variant="outline" className="border-border bg-secondary/60">Demo only</Badge>
              <Link href="/" className={buttonVariants({ variant: "outline", size: "sm" })}>Dashboard</Link>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1500px] px-4 py-6 sm:px-7 sm:py-8">
          <div className="mb-5 rounded-2xl border border-primary/15 bg-secondary/40 px-4 py-3 text-sm leading-6">
            This is a fixture workflow. Decisions shown here do not update server records or publish notices.
          </div>

          {isAdmin ? (
            <>
              <div className="grid gap-4 sm:grid-cols-3">
                {[
                  { label: "Unverified reports", value: "1", note: "community replay" },
                  { label: "Open verification tasks", value: "1", note: "resource recheck" },
                  { label: "Live source feeds", value: "0", note: "fixtures only" },
                ].map((metric) => (
                  <Card key={metric.label} className="rounded-2xl border border-border bg-card py-0 shadow-none">
                    <CardContent className="px-5 py-4">
                      <div className="text-xs font-medium text-muted-foreground">{metric.label}</div>
                      <div className="mt-1 text-2xl font-semibold">{metric.value}</div>
                      <div className="mt-1 text-xs text-muted-foreground">{metric.note}</div>
                    </CardContent>
                  </Card>
                ))}
              </div>

              <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1.15fr)_minmax(340px,0.85fr)]">
                <Card className="rounded-2xl border border-border bg-card py-0 shadow-none">
                  <CardContent className="px-5 py-5 sm:px-6">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <h2 className="text-lg font-semibold">Community report review</h2>
                        <p className="mt-1 text-sm text-muted-foreground">{sampleReport.area} · {sampleReport.updatedAt}</p>
                      </div>
                      <TrustBadge status={sampleReport.trust} />
                    </div>
                    <h3 className="mt-5 text-base font-semibold">{sampleReport.title}</h3>
                    <p className="mt-2 text-sm leading-6 text-muted-foreground">{sampleReport.detail}</p>
                    <dl className="mt-5 grid gap-4 border-t border-border pt-4 sm:grid-cols-2">
                      <div><dt className="text-xs text-muted-foreground">Source</dt><dd className="mt-1 text-sm">{sampleReport.source}</dd></div>
                      <div><dt className="text-xs text-muted-foreground">Review state</dt><dd className="mt-1 text-sm font-medium">{decision}</dd></div>
                    </dl>
                    <div className="mt-5 flex flex-wrap gap-2">
                      <Button variant="outline" onClick={() => setDecision("Marked verified · demo")}>Mark verified · demo</Button>
                      <Button variant="ghost" onClick={() => setDecision("Rejected · demo")}>Reject sample</Button>
                    </div>
                  </CardContent>
                </Card>

                <div className="space-y-5">
                  <Card className="rounded-2xl border border-border bg-card py-0 shadow-none">
                    <CardContent className="px-5 py-5">
                      <div className="flex items-center justify-between gap-3"><h2 className="font-semibold">Verification task</h2><Badge variant="outline">Open · fixture</Badge></div>
                      <p className="mt-3 text-sm font-medium">{sampleArea.followUp.title}</p>
                      <p className="mt-2 text-sm leading-6 text-muted-foreground">{sampleArea.followUp.detail}</p>
                      <Link href="/verifier" className="mt-4 inline-flex text-sm font-semibold text-primary underline-offset-4 hover:underline">Open verifier task →</Link>
                    </CardContent>
                  </Card>
                  <Card className="rounded-2xl border border-border bg-card py-0 shadow-none">
                    <CardContent className="px-5 py-5">
                      <div className="flex items-center justify-between gap-3"><h2 className="font-semibold">Notice approval</h2><Badge variant="outline" className="border-amber-300 bg-amber-50 text-amber-950">Awaiting human review</Badge></div>
                      <p className="mt-3 text-sm leading-6 text-muted-foreground">No notice is ready to publish. Any local update needs an authorized server-side approval before delivery.</p>
                    </CardContent>
                  </Card>
                </div>
              </div>
            </>
          ) : (
            <div className="mx-auto max-w-3xl">
              <Card className="rounded-2xl border border-border bg-card py-0 shadow-none">
                <CardContent className="px-5 py-5 sm:px-7 sm:py-7">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[0.1em] text-primary">Assigned sample task · North Maharashtra</p>
                      <h2 className="mt-2 text-xl font-semibold">{sampleArea.followUp.title}</h2>
                    </div>
                    <Badge variant="outline" className="border-amber-300 bg-amber-50 text-amber-950">{saved ? "Response saved · demo" : "Open · fixture"}</Badge>
                  </div>
                  <p className="mt-3 text-sm leading-6 text-muted-foreground">{sampleArea.followUp.detail}</p>

                  <dl className="mt-5 grid gap-4 rounded-xl border border-border bg-background p-4 sm:grid-cols-2">
                    <div><dt className="text-xs text-muted-foreground">Resource</dt><dd className="mt-1 text-sm font-semibold">{sampleResource.name}</dd></div>
                    <div><dt className="text-xs text-muted-foreground">Sample state</dt><dd className="mt-1 text-sm font-semibold">{sampleResource.availability} · checked {sampleResource.lastChecked}</dd></div>
                  </dl>

                  {saved ? (
                    <div role="status" className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm leading-6 text-emerald-950">
                      Response saved in this browser only. It has not changed the resource record or notified a coordinator.
                    </div>
                  ) : (
                    <form onSubmit={submitResponse} className="mt-6 space-y-5">
                      <fieldset className="space-y-2">
                        <legend className="text-sm font-semibold">What did you find?</legend>
                        {[
                          ["available", "Available"],
                          ["unavailable", "Unavailable"],
                          ["unable_to_verify", "Unable to verify"],
                        ].map(([value, label]) => (
                          <label key={value} className="flex cursor-pointer items-center gap-3 rounded-xl border border-border px-4 py-3 text-sm hover:bg-muted/50">
                            <input type="radio" name="task-response" value={value} checked={response === value} onChange={() => setResponse(value)} className="accent-[var(--primary)]" />
                            {label}
                          </label>
                        ))}
                      </fieldset>
                      <div className="space-y-2">
                        <Label htmlFor="verifier-notes">Evidence or note (optional)</Label>
                        <Textarea id="verifier-notes" value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Describe what you checked. Avoid personal information." className="min-h-24 resize-y" />
                      </div>
                      <Button type="submit">Save demo response</Button>
                    </form>
                  )}
                </CardContent>
              </Card>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
