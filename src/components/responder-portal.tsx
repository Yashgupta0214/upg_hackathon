"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  BellRing,
  CheckCircle2,
  ClipboardList,
  ExternalLink,
  Flame,
  LocateFixed,
  Lock,
  LogOut,
  MapPin,
  RefreshCw,
  ShieldAlert,
  Siren,
} from "lucide-react";
import { ApiError, apiData, formatDate } from "@/lib/api-client";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

type Agency = "police" | "fire";
type PortalTab = "police" | "fire" | "feed";
type FeedFilter = "all" | "police" | "fire" | "community";

type SessionStatus = {
  configured?: boolean;
  authenticated?: boolean;
};

type ResponderReport = {
  id: string;
  agency?: string | null;
  unit?: string | null;
  category?: string | null;
  hazard_type?: string | null;
  severity?: string | null;
  area?: string | null;
  headline?: string | null;
  incident_title?: string | null;
  description?: string | null;
  report_status?: string | null;
  status?: string | null;
  verification_state?: string | null;
  submitted_at?: string | null;
  observed_at?: string | null;
  verified_at?: string | null;
  created_at?: string | null;
  latitude?: number | string | null;
  longitude?: number | string | null;
  source_url?: string | null;
};

type SubmitResult = {
  report_id?: string;
  id?: string;
  incident_id?: string;
  headline?: string;
  agency?: Agency;
  notice_id?: string | null;
  alert_sent?: boolean;
};

const DEFAULT_LAT = 28.5245;
const DEFAULT_LON = 77.2066;

const CATEGORY_OPTIONS = [
  { value: "fire", label: "Fire" },
  { value: "public_safety", label: "Public safety" },
  { value: "traffic", label: "Traffic / road closure" },
  { value: "flood", label: "Flash flood" },
  { value: "heatwave", label: "Heatwave" },
  { value: "air_quality", label: "Severe air quality" },
  { value: "water_shortage", label: "Water shortage" },
  { value: "weather", label: "Severe weather" },
  { value: "other", label: "Other incident" },
] as const;

const SEVERITY_OPTIONS = [
  { value: "critical", label: "Critical — immediate life or property risk" },
  { value: "high", label: "High — urgent public precaution" },
  { value: "moderate", label: "Moderate — advisory & awareness" },
] as const;

function classifyReport(report: ResponderReport): "police" | "fire" | "community" {
  const explicit = report.agency?.trim().toLowerCase();
  if (explicit === "police") return "police";
  if (explicit === "fire" || explicit === "fire_dept" || explicit === "fire department") return "fire";

  const haystack = `${report.headline ?? ""} ${report.incident_title ?? ""} ${report.description ?? ""}`
    .trimStart()
    .toUpperCase();
  if (haystack.startsWith("[POLICE]")) return "police";
  if (haystack.startsWith("[FIRE DEPT]")) return "fire";
  return "community";
}

function readableLabel(value?: string | null): string {
  if (!value) return "Other";
  return value.replaceAll("_", " ").replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function formatCoords(lat?: number | string | null, lon?: number | string | null): string | null {
  if (lat === null || lat === undefined || lon === null || lon === undefined) return null;
  const latNum = Number(lat);
  const lonNum = Number(lon);
  if (!Number.isFinite(latNum) || !Number.isFinite(lonNum)) return null;
  return `${latNum.toFixed(4)}, ${lonNum.toFixed(4)}`;
}

function AgencyBadge({ agency }: { agency: "police" | "fire" | "community" }) {
  if (agency === "police") {
    return (
      <Badge variant="outline" className="gap-1.5 border-sky-200 bg-sky-50 text-sky-950">
        <ShieldAlert aria-hidden="true" className="size-3.5 text-sky-700" />
        Police
      </Badge>
    );
  }
  if (agency === "fire") {
    return (
      <Badge variant="outline" className="gap-1.5 border-rose-200 bg-rose-50 text-rose-950">
        <Flame aria-hidden="true" className="size-3.5 text-rose-700" />
        Fire Dept
      </Badge>
    );
  }
  return (
    <Badge variant="outline" className="gap-1.5 border-amber-200 bg-amber-50 text-amber-950">
      <ClipboardList aria-hidden="true" className="size-3.5 text-amber-700" />
      Community
    </Badge>
  );
}

function SeverityBadge({ severity }: { severity?: string | null }) {
  const normalized = severity?.toLowerCase();
  if (normalized === "critical") {
    return (
      <Badge variant="outline" className="border-rose-300 bg-rose-50 text-rose-950">
        Critical
      </Badge>
    );
  }
  if (normalized === "high") {
    return (
      <Badge variant="outline" className="border-orange-200 bg-orange-50 text-orange-950">
        High
      </Badge>
    );
  }
  if (normalized === "moderate") {
    return (
      <Badge variant="outline" className="border-slate-200 bg-slate-50 text-slate-900">
        Moderate
      </Badge>
    );
  }
  return null;
}

export function ResponderPortal() {
  const [checking, setChecking] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const [configured, setConfigured] = useState<boolean>(true);
  const [password, setPassword] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState("");

  const [tab, setTab] = useState<PortalTab>("police");
  const [feedFilter, setFeedFilter] = useState<FeedFilter>("all");
  const [reports, setReports] = useState<ResponderReport[]>([]);
  const [feedLoading, setFeedLoading] = useState(false);
  const [feedError, setFeedError] = useState("");
  const [lastRefreshed, setLastRefreshed] = useState<string | null>(null);

  // Report form state
  const [unit, setUnit] = useState("");
  const [headline, setHeadline] = useState("");
  const [category, setCategory] = useState<string>("public_safety");
  const [severity, setSeverity] = useState<string>("high");
  const [area, setArea] = useState("");
  const [latitude, setLatitude] = useState<string>(DEFAULT_LAT.toFixed(4));
  const [longitude, setLongitude] = useState<string>(DEFAULT_LON.toFixed(4));
  const [locating, setLocating] = useState(false);
  const [locationNote, setLocationNote] = useState("");
  const [description, setDescription] = useState("");
  const [referenceUrl, setReferenceUrl] = useState("");
  const [alertAll, setAlertAll] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [submitSuccess, setSubmitSuccess] = useState<{ reportId: string; agency: Agency; alertAll: boolean } | null>(null);

  const activeAgency: Agency = tab === "fire" ? "fire" : "police";

  const fetchReports = useCallback(async (silent = false): Promise<boolean> => {
    if (!silent) setFeedLoading(true);
    setFeedError("");
    try {
      const data = await apiData<ResponderReport[]>("/api/v1/responder/reports");
      setReports(Array.isArray(data) ? data : []);
      setLastRefreshed(new Date().toISOString());
      return true;
    } catch (cause) {
      if (cause instanceof ApiError && (cause.status === 401 || cause.status === 403)) {
        setAuthenticated(false);
        return false;
      }
      if (!silent) {
        setFeedError(cause instanceof Error ? cause.message : "Could not load the live dispatch feed.");
      }
      return false;
    } finally {
      if (!silent) setFeedLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    async function bootstrap() {
      try {
        const [sessionRes, reportsRes] = await Promise.allSettled([
          apiData<SessionStatus>("/api/v1/responder/session"),
          apiData<ResponderReport[]>("/api/v1/responder/reports"),
        ]);
        if (!active) return;

        if (sessionRes.status === "fulfilled") {
          if (typeof sessionRes.value.configured === "boolean") {
            setConfigured(sessionRes.value.configured);
          }
          const isAuth = Boolean(sessionRes.value.authenticated);
          if (reportsRes.status === "fulfilled") {
            setAuthenticated(true);
            setReports(Array.isArray(reportsRes.value) ? reportsRes.value : []);
            setLastRefreshed(new Date().toISOString());
          } else {
            setAuthenticated(isAuth);
            if (isAuth) {
              setFeedError(
                reportsRes.reason instanceof Error
                  ? reportsRes.reason.message
                  : "Live dispatch feed could not be loaded.",
              );
            }
          }
        } else if (reportsRes.status === "fulfilled") {
          setAuthenticated(true);
          setReports(Array.isArray(reportsRes.value) ? reportsRes.value : []);
          setLastRefreshed(new Date().toISOString());
        } else {
          setAuthenticated(false);
        }
      } finally {
        if (active) setChecking(false);
      }
    }
    void bootstrap();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!authenticated) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void fetchReports(true);
      }
    }, 15_000);
    return () => window.clearInterval(timer);
  }, [authenticated, fetchReports]);

  function selectTab(next: PortalTab) {
    setTab(next);
    setSubmitError("");
    setSubmitSuccess(null);
    if (next === "police" && category === "fire") {
      setCategory("public_safety");
    } else if (next === "fire" && category === "public_safety") {
      setCategory("fire");
    }
  }

  function detectLocation() {
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      setLatitude(DEFAULT_LAT.toFixed(4));
      setLongitude(DEFAULT_LON.toFixed(4));
      setLocationNote(`Geolocation is unavailable in this browser. Defaulted to ${DEFAULT_LAT.toFixed(4)}, ${DEFAULT_LON.toFixed(4)}.`);
      return;
    }
    setLocating(true);
    setLocationNote("");
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLatitude(position.coords.latitude.toFixed(4));
        setLongitude(position.coords.longitude.toFixed(4));
        setLocationNote("GPS coordinates captured from this device.");
        setLocating(false);
      },
      () => {
        setLatitude(DEFAULT_LAT.toFixed(4));
        setLongitude(DEFAULT_LON.toFixed(4));
        setLocationNote(`Location access denied. Defaulted to ${DEFAULT_LAT.toFixed(4)}, ${DEFAULT_LON.toFixed(4)} — you can edit these coordinates.`);
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 60_000 },
    );
  }

  async function handleUnlock(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAuthBusy(true);
    setAuthError("");
    try {
      await apiData<{ authenticated?: boolean }>("/api/v1/responder/session", {
        method: "POST",
        body: JSON.stringify({ password }),
      });
      setPassword("");
      setAuthenticated(true);
      await fetchReports(false);
    } catch (cause) {
      setAuthError(cause instanceof Error ? cause.message : "Could not unlock Police & Fire Desk.");
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleSignOut() {
    await fetch("/api/v1/responder/session", {
      method: "DELETE",
      credentials: "same-origin",
      cache: "no-store",
    }).catch(() => null);
    setAuthenticated(false);
    setReports([]);
    setSubmitSuccess(null);
    setSubmitError("");
    setFeedError("");
    setPassword("");
  }

  async function handleSubmitReport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitError("");
    setSubmitSuccess(null);

    const latNum = Number(latitude);
    const lonNum = Number(longitude);
    if (!Number.isFinite(latNum) || latNum < -90 || latNum > 90) {
      setSubmitError("Enter a valid latitude between -90 and 90.");
      return;
    }
    if (!Number.isFinite(lonNum) || lonNum < -180 || lonNum > 180) {
      setSubmitError("Enter a valid longitude between -180 and 180.");
      return;
    }
    const trimmedUrl = referenceUrl.trim();
    if (trimmedUrl && !/^https?:\/\//i.test(trimmedUrl)) {
      setSubmitError("Reference link must start with https:// or http://.");
      return;
    }

    setSubmitting(true);
    try {
      const result = await apiData<SubmitResult>("/api/v1/responder/reports", {
        method: "POST",
        body: JSON.stringify({
          agency: activeAgency,
          station: unit.trim(),
          headline: headline.trim(),
          category,
          severity,
          ...(area.trim() ? { area: area.trim() } : {}),
          latitude: latNum,
          longitude: lonNum,
          description: description.trim(),
          ...(trimmedUrl ? { source_url: trimmedUrl } : {}),
          alert_all: alertAll,
        }),
      });
      const reportId = result.report_id ?? result.id ?? "";
      setSubmitSuccess({ reportId, agency: activeAgency, alertAll: Boolean(result.alert_sent ?? alertAll) });
      setHeadline("");
      setDescription("");
      setReferenceUrl("");
      setArea("");
      await fetchReports(true);
    } catch (cause) {
      if (cause instanceof ApiError && (cause.status === 401 || cause.status === 403)) {
        setAuthenticated(false);
      }
      setSubmitError(cause instanceof Error ? cause.message : "Official report could not be submitted.");
    } finally {
      setSubmitting(false);
    }
  }

  const counts = useMemo(() => {
    const result = { all: reports.length, police: 0, fire: 0, community: 0 };
    for (const report of reports) {
      const bucket = classifyReport(report);
      result[bucket] += 1;
    }
    return result;
  }, [reports]);

  const filteredReports = useMemo(() => {
    if (feedFilter === "all") return reports;
    return reports.filter((report) => classifyReport(report) === feedFilter);
  }, [reports, feedFilter]);

  if (checking) {
    return (
      <main className="flex min-h-svh items-center justify-center bg-background px-4 py-12 text-sm text-muted-foreground">
        Checking Police &amp; Fire Desk session…
      </main>
    );
  }

  if (!authenticated) {
    return (
      <main className="min-h-svh overflow-x-clip bg-background px-4 py-8 sm:px-6 sm:py-12">
        <div className="mx-auto max-w-md">
          <Link
            href="/"
            className="inline-flex min-h-11 items-center gap-2 rounded-lg text-sm font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
          >
            <ArrowLeft aria-hidden="true" className="size-4" />
            Back to dashboard
          </Link>

          <Card className="mt-6 rounded-2xl border-border bg-card shadow-none">
            <CardContent className="p-6 sm:p-7">
              <div className="flex items-center gap-3">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground">
                  <Siren aria-hidden="true" className="size-5" />
                </span>
                <div>
                  <Badge variant="outline" className="mb-1 border-primary/25 bg-primary/5 text-foreground">
                    Official reporting desk
                  </Badge>
                  <h1 className="text-xl font-semibold tracking-[-0.03em] text-foreground">
                    Police &amp; Fire Desk Access
                  </h1>
                </div>
              </div>

              <p className="mt-4 text-sm leading-6 text-muted-foreground">
                Authorized Police and Fire Department personnel can file verified incidents and broadcast urgent safety instructions directly to live devices. No email or resident account is required.
              </p>

              {!configured ? (
                <div
                  role="alert"
                  className="mt-4 flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs leading-5 text-amber-950"
                >
                  <AlertTriangle aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-amber-700" />
                  <span>
                    Desk password is not configured on the server yet. Set <code>RESPONDER_PASSWORD</code> (or <code>ADMIN_PASSWORD</code>) to enable sign-in.
                  </span>
                </div>
              ) : null}

              <form onSubmit={handleUnlock} className="mt-5 space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="responder-password">Desk access password</Label>
                  <Input
                    id="responder-password"
                    type="password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder="Enter Police & Fire Desk password"
                    autoComplete="current-password"
                    required
                    className="min-h-11 bg-background"
                  />
                </div>

                {authError ? (
                  <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm text-rose-950">
                    {authError}
                  </p>
                ) : null}

                <Button type="submit" disabled={authBusy || !password} className="min-h-11 w-full gap-2">
                  <Lock aria-hidden="true" className="size-4" />
                  {authBusy ? "Unlocking desk…" : "Unlock Police & Fire Desk"}
                </Button>
              </form>

              <p className="mt-5 border-t border-border pt-4 text-xs leading-5 text-muted-foreground">
                For immediate life-threatening emergencies, always coordinate through official dispatch and <strong>112</strong>.
              </p>
            </CardContent>
          </Card>
        </div>
      </main>
    );
  }

  return (
    <div className="min-h-svh overflow-x-clip bg-background text-foreground">
      <header className="sticky top-0 z-20 border-b border-border bg-card/95 px-4 py-3.5 backdrop-blur sm:px-6">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 flex-wrap items-center gap-3">
            <Link
              href="/"
              className={cn(
                buttonVariants({ variant: "outline", size: "sm" }),
                "min-h-11 gap-1.5 rounded-xl bg-background sm:min-h-10",
              )}
            >
              <ArrowLeft aria-hidden="true" className="size-4" />
              Back to dashboard
            </Link>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <Badge
                  variant="outline"
                  className="gap-1.5 border-primary/30 bg-primary/5 px-2.5 py-0.5 text-xs font-semibold text-foreground"
                >
                  <Siren aria-hidden="true" className="size-3.5 text-primary" />
                  Police &amp; Fire Desk
                </Badge>
                {lastRefreshed ? (
                  <span className="text-xs text-muted-foreground tabular-nums">
                    Updated {formatDate(lastRefreshed)}
                  </span>
                ) : null}
              </div>
              <h1 className="mt-0.5 break-words text-lg font-semibold tracking-[-0.025em] sm:truncate sm:text-xl">
                Official Incident Reporting
              </h1>
            </div>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              void handleSignOut();
            }}
            className="min-h-11 gap-1.5 rounded-xl bg-background sm:min-h-10"
          >
            <LogOut aria-hidden="true" className="size-4" />
            Sign out
          </Button>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 sm:py-8">
        <div
          role="tablist"
          aria-label="Responder portal modes"
          className="grid grid-cols-1 gap-2 rounded-2xl border border-border bg-card p-2 sm:grid-cols-3"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === "police"}
            onClick={() => selectTab("police")}
            className={cn(
              "flex min-h-12 w-full min-w-0 items-center justify-center gap-2.5 rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-ring",
              tab === "police"
                ? "border border-sky-200 bg-sky-50 text-sky-950"
                : "border border-transparent text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            <ShieldAlert
              aria-hidden="true"
              className={cn("size-4 shrink-0", tab === "police" ? "text-sky-700" : "text-muted-foreground")}
            />
            <span className="truncate">Police Report</span>
            <Badge
              variant="outline"
              className={cn(
                "ml-auto shrink-0 border text-[0.68rem] sm:ml-0",
                tab === "police" ? "border-sky-300 bg-white text-sky-900" : "border-border bg-background text-muted-foreground",
              )}
            >
              Official
            </Badge>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={tab === "fire"}
            onClick={() => selectTab("fire")}
            className={cn(
              "flex min-h-12 w-full min-w-0 items-center justify-center gap-2.5 rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-ring",
              tab === "fire"
                ? "border border-rose-200 bg-rose-50 text-rose-950"
                : "border border-transparent text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            <Flame
              aria-hidden="true"
              className={cn("size-4 shrink-0", tab === "fire" ? "text-rose-700" : "text-muted-foreground")}
            />
            <span className="truncate">Fire Dept Report</span>
            <Badge
              variant="outline"
              className={cn(
                "ml-auto shrink-0 border text-[0.68rem] sm:ml-0",
                tab === "fire" ? "border-rose-300 bg-white text-rose-900" : "border-border bg-background text-muted-foreground",
              )}
            >
              Official
            </Badge>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={tab === "feed"}
            onClick={() => {
              selectTab("feed");
              void fetchReports(false);
            }}
            className={cn(
              "flex min-h-12 w-full min-w-0 items-center justify-center gap-2.5 rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-ring",
              tab === "feed"
                ? "border border-primary/25 bg-primary/10 text-foreground"
                : "border border-transparent text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            <ClipboardList
              aria-hidden="true"
              className={cn("size-4 shrink-0", tab === "feed" ? "text-primary" : "text-muted-foreground")}
            />
            <span className="truncate">Live Dispatch Feed</span>
            <Badge variant="outline" className="ml-auto shrink-0 border-border bg-background text-[0.68rem] tabular-nums sm:ml-0">
              {counts.all}
            </Badge>
          </button>
        </div>

        {tab === "feed" ? (
          <section aria-label="Live Dispatch Feed" className="mt-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter dispatch reports">
                {(
                  [
                    { id: "all", label: "All", count: counts.all },
                    { id: "police", label: "Police", count: counts.police },
                    { id: "fire", label: "Fire", count: counts.fire },
                    { id: "community", label: "Community", count: counts.community },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={feedFilter === item.id}
                    onClick={() => setFeedFilter(item.id)}
                    className={cn(
                      "inline-flex min-h-11 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-ring sm:min-h-9",
                      feedFilter === item.id
                        ? "border-foreground bg-foreground text-background"
                        : "border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground",
                    )}
                  >
                    {item.label}
                    <span className="tabular-nums opacity-80">{item.count}</span>
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs text-muted-foreground">Auto-refreshes every 15s</span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={feedLoading}
                  onClick={() => {
                    void fetchReports(false);
                  }}
                  className="min-h-11 gap-1.5 rounded-xl bg-card sm:min-h-9"
                >
                  <RefreshCw aria-hidden="true" className={cn("size-3.5", feedLoading && "animate-spin")} />
                  Refresh
                </Button>
              </div>
            </div>

            {feedError ? (
              <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-950">
                {feedError}
              </div>
            ) : null}

            {filteredReports.length === 0 ? (
              <Card className="rounded-2xl border-dashed border-border bg-card shadow-none">
                <CardContent className="p-6 text-center">
                  <p className="text-sm font-semibold text-foreground">No reports in this view yet</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {feedLoading
                      ? "Loading live dispatch reports…"
                      : "New Police, Fire Dept, and community reports will appear here automatically."}
                  </p>
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-3">
                {filteredReports.map((report) => {
                  const bucket = classifyReport(report);
                  const coords = formatCoords(report.latitude, report.longitude);
                  const title = report.headline || report.incident_title || readableLabel(report.category || report.hazard_type);
                  const statusText = report.report_status || report.status || report.verification_state;
                  const timestamp = report.submitted_at || report.observed_at || report.verified_at || report.created_at;
                  return (
                    <Card key={report.id} className="min-w-0 rounded-2xl border-border bg-card shadow-none">
                      <CardContent className="min-w-0 p-4 sm:p-5">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="min-w-0 flex-1 space-y-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <AgencyBadge agency={bucket} />
                              <SeverityBadge severity={report.severity} />
                              {report.category || report.hazard_type ? (
                                <Badge variant="outline" className="border-border bg-background text-muted-foreground">
                                  {readableLabel(report.category || report.hazard_type)}
                                </Badge>
                              ) : null}
                              {statusText ? (
                                <Badge variant="outline" className="border-emerald-200 bg-emerald-50 text-emerald-950 capitalize">
                                  {statusText.replaceAll("_", " ")}
                                </Badge>
                              ) : null}
                            </div>

                            <h2 className="break-words text-base font-semibold tracking-[-0.015em] text-foreground">
                              {title}
                            </h2>

                            {report.description ? (
                              <p className="whitespace-pre-wrap break-words text-sm leading-6 text-muted-foreground">
                                {report.description}
                              </p>
                            ) : null}

                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                              {report.unit ? <span className="break-words font-medium text-foreground">{report.unit}</span> : null}
                              {report.area ? <span className="break-words">{report.area}</span> : null}
                              {coords ? (
                                <span className="inline-flex items-center gap-1 tabular-nums">
                                  <MapPin aria-hidden="true" className="size-3.5 shrink-0" />
                                  {coords}
                                </span>
                              ) : null}
                              {timestamp ? <span className="tabular-nums">{formatDate(timestamp)}</span> : null}
                            </div>
                          </div>

                          <Link
                            href={`/reports/${report.id}`}
                            className={cn(
                              buttonVariants({ variant: "outline", size: "sm" }),
                              "min-h-11 w-full shrink-0 justify-center gap-1.5 rounded-xl bg-background sm:min-h-10 sm:w-auto",
                            )}
                          >
                            View report
                            <ExternalLink aria-hidden="true" className="size-3.5 shrink-0" />
                          </Link>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )}
          </section>
        ) : (
          <section
            aria-label={activeAgency === "police" ? "Police Official Report" : "Fire Department Official Report"}
            className="mt-6"
          >
            {submitSuccess ? (
              <div
                role="status"
                className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-4 text-sm text-emerald-950"
              >
                <div className="flex min-w-0 items-start gap-2.5">
                  <CheckCircle2 aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-emerald-700" />
                  <div className="min-w-0">
                    <p className="break-words font-semibold">
                      {submitSuccess.agency === "police" ? "Official Police report" : "Official Fire Dept report"} submitted
                    </p>
                    <p className="mt-0.5 break-words text-xs leading-5 text-emerald-900">
                      {submitSuccess.alertAll
                        ? "Live device broadcast was requested for all active Surakshit SOS dashboards."
                        : "Saved to the verified incident feed without triggering the live buzzer."}
                    </p>
                  </div>
                </div>
                {submitSuccess.reportId ? (
                  <Link
                    href={`/reports/${submitSuccess.reportId}`}
                    className={cn(
                      buttonVariants({ variant: "outline", size: "sm" }),
                      "min-h-11 w-full justify-center gap-1.5 rounded-xl border-emerald-300 bg-white text-emerald-950 hover:bg-emerald-100 sm:min-h-10 sm:w-auto",
                    )}
                  >
                    Open report
                    <ExternalLink aria-hidden="true" className="size-3.5" />
                  </Link>
                ) : null}
              </div>
            ) : null}

            <Card className="rounded-2xl border-border bg-card shadow-none">
              <CardContent className="p-5 sm:p-7">
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-5">
                  <div className="flex min-w-0 items-start gap-3">
                    <span
                      className={cn(
                        "flex size-11 shrink-0 items-center justify-center rounded-xl border",
                        activeAgency === "police"
                          ? "border-sky-200 bg-sky-50 text-sky-700"
                          : "border-rose-200 bg-rose-50 text-rose-700",
                      )}
                    >
                      {activeAgency === "police" ? (
                        <ShieldAlert aria-hidden="true" className="size-5" />
                      ) : (
                        <Flame aria-hidden="true" className="size-5" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="break-words text-lg font-semibold tracking-[-0.02em] text-foreground">
                          {activeAgency === "police" ? "File Official Police Report" : "File Official Fire Dept Report"}
                        </h2>
                        <AgencyBadge agency={activeAgency} />
                      </div>
                      <p className="mt-1 max-w-2xl text-sm leading-6 text-muted-foreground">
                        {activeAgency === "police"
                          ? "Published as an official Police notice with clear source attribution. Residents will see exact guidance and incident location."
                          : "Published as an official Fire Department notice with clear source attribution. Residents will see evacuation and safety guidance."}
                      </p>
                    </div>
                  </div>
                </div>

                <form onSubmit={handleSubmitReport} className="mt-6 grid gap-5 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="responder-unit">Station / Unit ID</Label>
                    <Input
                      id="responder-unit"
                      value={unit}
                      onChange={(event) => setUnit(event.target.value)}
                      placeholder={
                        activeAgency === "police"
                          ? "Saket Police Station · Unit 4"
                          : "Nehru Place Fire Station"
                      }
                      minLength={2}
                      maxLength={120}
                      required
                      className="min-h-11 bg-background"
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="responder-area">Affected area label (optional)</Label>
                    <Input
                      id="responder-area"
                      value={area}
                      onChange={(event) => setArea(event.target.value)}
                      placeholder={
                        activeAgency === "police"
                          ? "Example: Saket Metro Gate 2 & Press Enclave Rd"
                          : "Example: Market Road Gate, Sector 5"
                      }
                      maxLength={200}
                      className="min-h-11 bg-background"
                    />
                  </div>

                  <div className="space-y-2 sm:col-span-2">
                    <Label htmlFor="responder-headline">Incident headline</Label>
                    <Input
                      id="responder-headline"
                      value={headline}
                      onChange={(event) => setHeadline(event.target.value)}
                      placeholder={
                        activeAgency === "police"
                          ? "Example: Road closure & security cordon near Market Road"
                          : "Example: Smoke & fire near Market Road gate"
                      }
                      minLength={3}
                      maxLength={140}
                      required
                      className="min-h-11 bg-background"
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="responder-category">Category</Label>
                    <select
                      id="responder-category"
                      value={category}
                      onChange={(event) => setCategory(event.target.value)}
                      className="min-h-11 w-full min-w-0 rounded-xl border border-input bg-background px-3 text-base text-foreground focus-visible:outline-2 focus-visible:outline-ring sm:text-sm"
                    >
                      {CATEGORY_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="responder-severity">Severity</Label>
                    <select
                      id="responder-severity"
                      value={severity}
                      onChange={(event) => setSeverity(event.target.value)}
                      className="min-h-11 w-full min-w-0 rounded-xl border border-input bg-background px-3 text-base text-foreground focus-visible:outline-2 focus-visible:outline-ring sm:text-sm"
                    >
                      {SEVERITY_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-2 sm:col-span-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Label htmlFor="responder-lat">GPS coordinates</Label>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={locating}
                        onClick={detectLocation}
                        className="min-h-11 w-full gap-1.5 rounded-xl bg-background sm:min-h-9 sm:w-auto"
                      >
                        <LocateFixed aria-hidden="true" className="size-3.5 text-primary" />
                        {locating ? "Locating…" : "Use my location"}
                      </Button>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1">
                        <Label htmlFor="responder-lat" className="text-xs text-muted-foreground">
                          Latitude
                        </Label>
                        <Input
                          id="responder-lat"
                          type="number"
                          inputMode="decimal"
                          step="any"
                          min={-90}
                          max={90}
                          value={latitude}
                          onChange={(event) => setLatitude(event.target.value)}
                          required
                          className="min-h-11 w-full bg-background text-base tabular-nums sm:text-sm"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="responder-lon" className="text-xs text-muted-foreground">
                          Longitude
                        </Label>
                        <Input
                          id="responder-lon"
                          type="number"
                          inputMode="decimal"
                          step="any"
                          min={-180}
                          max={180}
                          value={longitude}
                          onChange={(event) => setLongitude(event.target.value)}
                          required
                          className="min-h-11 w-full bg-background text-base tabular-nums sm:text-sm"
                        />
                      </div>
                    </div>
                    {locationNote ? (
                      <p role="status" className="text-xs text-muted-foreground">
                        {locationNote}
                      </p>
                    ) : null}
                  </div>

                  <div className="space-y-2 sm:col-span-2">
                    <Label htmlFor="responder-description">Details &amp; public safety instructions</Label>
                    <Textarea
                      id="responder-description"
                      value={description}
                      onChange={(event) => setDescription(event.target.value)}
                      placeholder="State what happened, roads or buildings affected, active response units, and exact steps residents should take right now."
                      minLength={5}
                      maxLength={3000}
                      required
                      className="min-h-32 bg-background"
                    />
                  </div>

                  <div className="space-y-2 sm:col-span-2">
                    <Label htmlFor="responder-url">Reference link (optional)</Label>
                    <Input
                      id="responder-url"
                      type="url"
                      inputMode="url"
                      value={referenceUrl}
                      onChange={(event) => setReferenceUrl(event.target.value)}
                      placeholder="https://..."
                      maxLength={2048}
                      className="min-h-11 bg-background"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label
                      htmlFor="responder-alert-all"
                      className={cn(
                        "flex min-h-14 cursor-pointer items-start gap-3 rounded-xl border p-3.5 text-sm transition-colors",
                        alertAll
                          ? "border-primary/35 bg-primary/5"
                          : "border-border bg-background hover:bg-muted/50",
                      )}
                    >
                      <input
                        id="responder-alert-all"
                        type="checkbox"
                        checked={alertAll}
                        onChange={(event) => setAlertAll(event.target.checked)}
                        className="mt-0.5 size-4 accent-[var(--primary)]"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5 font-semibold text-foreground">
                          <BellRing aria-hidden="true" className="size-4 text-primary" />
                          Alert &amp; buzz all live devices immediately
                        </span>
                        <span className="mt-0.5 block text-xs leading-5 text-muted-foreground">
                          When checked, Surakshit SOS also broadcasts an immediate live alert and buzzer notification to connected dashboards.
                        </span>
                      </span>
                    </label>
                  </div>

                  {submitError ? (
                    <div
                      role="alert"
                      className="sm:col-span-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-950"
                    >
                      {submitError}
                    </div>
                  ) : null}

                  <div className="flex flex-wrap items-center gap-3 pt-1 sm:col-span-2">
                    <Button
                      type="submit"
                      disabled={submitting || unit.trim().length < 2 || headline.trim().length < 3 || description.trim().length < 5}
                      className="min-h-11 w-full gap-2 px-6 sm:w-auto"
                    >
                      {activeAgency === "police" ? (
                        <ShieldAlert aria-hidden="true" className="size-4" />
                      ) : (
                        <Flame aria-hidden="true" className="size-4" />
                      )}
                      {submitting
                        ? "Submitting official report…"
                        : activeAgency === "police"
                          ? "Publish Police report"
                          : "Publish Fire Dept report"}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => selectTab("feed")}
                      className="min-h-11 w-full rounded-xl bg-background sm:w-auto"
                    >
                      View live dispatch feed
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          </section>
        )}
      </main>
    </div>
  );
}
