"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Bell, ExternalLink, LogOut, Save, UserRound } from "lucide-react";
import { ApiError, apiData, type Profile } from "@/lib/api-client";
import { saveLanguage } from "@/lib/language-store";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { buttonVariants } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

type Preferences = {
  preferred_language: string;
  web_push_enabled: boolean;
  sms_enabled: boolean;
  hazard_types: string[];
  quiet_hours_start: string | null;
  quiet_hours_end: string | null;
};
type Notification = { id: string; title: string; body: string; channel: string; status: string; created_at: string; delivered_at?: string | null; source_summary?: Array<{ title?: string; source_url?: string }> };
const defaults: Preferences = { preferred_language: "en-IN", web_push_enabled: false, sms_enabled: false, hazard_types: ["heatwave", "weather", "flood", "air_quality", "fire", "water_shortage", "traffic", "public_safety"], quiet_hours_start: null, quiet_hours_end: null };
const normalizeQuietHour = (value: string | null | undefined) => (value ? value.slice(0, 5) : null);

function noticeSource(sources: Notification["source_summary"]) {
  const source = sources?.find((item) => {
    if (!item?.source_url) return false;
    try { const url = new URL(item.source_url); return url.protocol === "https:" || url.protocol === "http:"; }
    catch { return false; }
  });
  return source?.source_url ? { url: source.source_url, title: source.title || "View verified report details" } : null;
}

export function AccountPage() {
  const router = useRouter();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [preferences, setPreferences] = useState(defaults);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [pushSubscribed, setPushSubscribed] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushNotConfigured, setPushNotConfigured] = useState(false);

  useEffect(() => {
    let mounted = true;
    Promise.all([
      apiData<Profile>("/api/v1/me"),
      apiData<Partial<Preferences>>("/api/v1/preferences"),
      apiData<Notification[]>("/api/v1/notifications"),
    ]).then(([user, prefs, notices]) => {
      if (!mounted) return;
      setProfile(user);
      setPreferences({
        ...defaults,
        ...prefs,
        web_push_enabled: prefs.web_push_enabled ?? false,
        sms_enabled: prefs.sms_enabled ?? false,
        hazard_types: prefs.hazard_types ?? defaults.hazard_types,
        quiet_hours_start: normalizeQuietHour(prefs.quiet_hours_start),
        quiet_hours_end: normalizeQuietHour(prefs.quiet_hours_end),
      });
      setNotifications(notices);
    }).catch((cause: unknown) => {
      if (mounted) setError(cause instanceof Error ? cause.message : "Account could not be loaded.");
    }).finally(() => { if (mounted) setLoading(false); });
    return () => { mounted = false; };
  }, []);

  useEffect(() => {
    if (!("serviceWorker" in navigator) || !("PushManager" in window)) return;
    navigator.serviceWorker.register("/sw.js").then((registration) => registration.pushManager.getSubscription())
      .then((subscription) => setPushSubscribed(Boolean(subscription))).catch(() => undefined);
  }, []);

  function decodeVapidKey(value: string) {
    const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, "=");
    return Uint8Array.from(atob(padded), (character) => character.charCodeAt(0));
  }

  async function togglePush() {
    setPushBusy(true); setError(""); setSaved(false); setPushNotConfigured(false);
    try {
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
        throw new Error("This browser does not support web notifications.");
      }
      const registration = await navigator.serviceWorker.register("/sw.js");
      const existing = await registration.pushManager.getSubscription();
      if (existing) {
        await apiData("/api/v1/push/subscriptions", { method: "DELETE", body: JSON.stringify({ endpoint: existing.endpoint }) });
        await existing.unsubscribe();
        setPushSubscribed(false);
        setPreferences((current) => ({ ...current, web_push_enabled: false }));
      } else {
        const permission = Notification.permission === "granted" ? "granted" : await Notification.requestPermission();
        if (permission !== "granted") throw new Error("Allow notifications in your browser to receive Surakshit SOS alerts.");
        const { public_key } = await apiData<{ public_key: string }>("/api/v1/push/public-key");
        const subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: decodeVapidKey(public_key) });
        await apiData("/api/v1/push/subscriptions", { method: "POST", body: JSON.stringify(subscription.toJSON()) });
        setPushSubscribed(true);
        setPreferences((current) => ({ ...current, web_push_enabled: true }));
      }
      setSaved(true);
    } catch (cause) {
      if (cause instanceof ApiError && (cause.code === "PUSH_NOT_CONFIGURED" || (cause.status === 503 && /not configured/i.test(cause.message)))) {
        setPushNotConfigured(true);
      } else {
        setError(cause instanceof Error ? cause.message : "Browser notifications could not be updated.");
      }
    }
    finally { setPushBusy(false); }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setError(""); setSaved(false);
    try {
      const payload: Preferences = {
        ...preferences,
        quiet_hours_start: normalizeQuietHour(preferences.quiet_hours_start),
        quiet_hours_end: normalizeQuietHour(preferences.quiet_hours_end),
      };
      await apiData("/api/v1/preferences", { method: "POST", body: JSON.stringify(payload) });
      const language = preferences.preferred_language.startsWith("hi") ? "hi" : preferences.preferred_language.startsWith("mr") ? "mr" : "en";
      saveLanguage(language);
      setSaved(true);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Preferences could not be saved."); }
    finally { setBusy(false); }
  }

  async function signOut() {
    await fetch("/api/auth/sign-out", { method: "POST", credentials: "same-origin" });
    router.replace("/"); router.refresh();
  }

  if (loading) return <main className="mx-auto max-w-4xl overflow-x-clip px-4 py-10 text-sm text-muted-foreground">Loading account…</main>;
  if (!profile) return <main className="mx-auto min-h-svh max-w-4xl overflow-x-clip px-4 py-8 sm:px-7"><Link href="/" className="inline-flex min-h-11 items-center gap-2 text-sm text-muted-foreground"><ArrowLeft className="size-4" />Dashboard</Link><Card className="mt-6 rounded-2xl"><CardContent className="p-6"><h1 className="text-2xl font-semibold">Sign in to view your account</h1><p className="mt-2 break-words text-sm text-muted-foreground">{error || "Account preferences and notifications are available after sign-in."}</p><Link href="/sign-in" className={`${buttonVariants()} mt-5 min-h-11`}>Sign in</Link></CardContent></Card></main>;

  return (
    <main className="mx-auto min-h-svh max-w-5xl overflow-x-clip px-4 py-6 pb-24 sm:px-7 sm:py-10">
      <div className="flex flex-wrap items-start justify-between gap-4"><div className="min-w-0"><Link href="/" className="inline-flex min-h-11 items-center gap-2 text-sm text-muted-foreground"><ArrowLeft className="size-4" />Dashboard</Link><p className="mt-4 text-xs font-semibold uppercase tracking-[0.12em] text-primary">Surakshit SOS · account</p><h1 className="mt-1 break-words text-3xl font-semibold tracking-[-0.04em]">Your settings</h1></div><Button variant="outline" className="min-h-11 w-full sm:w-auto" onClick={signOut}><LogOut className="size-4" />Sign out</Button></div>
      <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,0.82fr)_minmax(0,1.18fr)]">
        <Card className="h-fit min-w-0 rounded-2xl border-border shadow-none"><CardContent className="min-w-0 p-5 sm:p-6"><div className="flex items-center gap-3"><span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-secondary text-primary"><UserRound className="size-5" /></span><div className="min-w-0"><h2 className="font-semibold">Profile</h2><p className="text-sm text-muted-foreground">Signed-in identity</p></div></div><dl className="mt-5 space-y-4"><div><dt className="text-xs text-muted-foreground">Name</dt><dd className="mt-1 break-words text-sm font-medium">{profile.display_name}</dd></div><div><dt className="text-xs text-muted-foreground">Access role</dt><dd className="mt-1"><Badge variant="outline" className="capitalize">{profile.role}</Badge></dd></div><div><dt className="text-xs text-muted-foreground">Account ID</dt><dd className="mt-1 break-all font-mono text-xs">{profile.id}</dd></div></dl></CardContent></Card>

        <Card className="min-w-0 rounded-2xl border-border shadow-none"><CardContent className="min-w-0 p-5 sm:p-6"><h2 className="font-semibold">Notification preferences</h2><p className="mt-1 break-words text-sm leading-6 text-muted-foreground">In-app notices are available here. Browser push requires server setup and browser permission; SMS is not connected yet.</p><form onSubmit={save} className="mt-5 space-y-5">
          <div className="space-y-2"><Label htmlFor="language">Language</Label><Select value={preferences.preferred_language} onValueChange={(value) => { if (value) setPreferences((current) => ({ ...current, preferred_language: value })); }}><SelectTrigger id="language" className="min-h-11 w-full text-base sm:text-sm"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="en-IN">English</SelectItem><SelectItem value="hi-IN">हिन्दी</SelectItem><SelectItem value="mr-IN">मराठी</SelectItem></SelectContent></Select></div>
          <fieldset className="space-y-2"><legend className="text-sm font-medium">Hazards you want to follow</legend><div className="grid grid-cols-1 gap-2 sm:grid-cols-2">{[["heatwave", "Heat"], ["weather", "Severe weather"], ["flood", "Flooding"], ["air_quality", "Air quality"], ["fire", "Fire"], ["water_shortage", "Water supply"], ["traffic", "Traffic"], ["public_safety", "Public safety"]].map(([value, label]) => <label key={value} className="flex min-h-11 min-w-0 items-center gap-3 rounded-xl border border-border px-3 text-sm break-words"><input type="checkbox" checked={preferences.hazard_types.includes(value)} onChange={(event) => setPreferences((current) => ({ ...current, hazard_types: event.target.checked ? [...current.hazard_types, value] : current.hazard_types.filter((item) => item !== value) }))} className="size-4 shrink-0 accent-[var(--primary)]" />{label}</label>)}</div></fieldset>
          <div className="grid gap-3 sm:grid-cols-2"><div className="flex min-h-12 flex-col items-stretch justify-between gap-3 rounded-xl border border-border p-3 text-sm sm:flex-row sm:items-center"><span className="min-w-0 break-words">Browser alerts<small className="mt-1 block text-xs leading-5 text-muted-foreground">{pushSubscribed ? "This browser is subscribed to Surakshit SOS push." : "Enable alerts on this browser. Requires internet at delivery time."}</small></span><Button type="button" variant="outline" className="min-h-11 w-full shrink-0 sm:min-h-10 sm:w-auto" disabled={pushBusy} onClick={togglePush}>{pushBusy ? "Working…" : pushSubscribed ? "Turn off" : "Enable"}</Button></div><label className="flex min-h-12 min-w-0 items-start gap-3 rounded-xl border border-border p-3 text-sm"><input type="checkbox" className="mt-0.5 size-4 shrink-0 accent-[var(--primary)]" checked={preferences.sms_enabled} onChange={(event) => setPreferences((current) => ({ ...current, sms_enabled: event.target.checked }))} /><span className="min-w-0 break-words">SMS preference<small className="mt-1 block text-xs leading-5 text-muted-foreground">No SMS is sent until a provider is selected and configured.</small></span></label></div>
          {pushNotConfigured ? (
            <p role="status" className="break-words rounded-xl border border-border bg-secondary/50 p-3 text-sm leading-6 text-foreground">
              Background web push is not configured on this server yet. To get immediate alerts and a buzzer in any browser while the page is open (no server push keys needed), go to the{" "}
              <Link href="/" className="font-semibold text-primary underline underline-offset-4">main dashboard</Link>{" "}
              and click <strong>Enable device alerts</strong>. To unlock background push while Surakshit SOS is closed, set{" "}
              <code className="break-all rounded bg-muted px-1 py-0.5 font-mono text-xs">WEB_PUSH_VAPID_PUBLIC_KEY</code>,{" "}
              <code className="break-all rounded bg-muted px-1 py-0.5 font-mono text-xs">WEB_PUSH_VAPID_PRIVATE_KEY</code>, and{" "}
              <code className="break-all rounded bg-muted px-1 py-0.5 font-mono text-xs">WEB_PUSH_VAPID_SUBJECT</code>{" "}
              in Railway Variables.
            </p>
          ) : null}
          <div className="grid gap-3 sm:grid-cols-2"><div className="space-y-2"><Label htmlFor="quiet-start">Quiet hours start</Label><Input id="quiet-start" type="time" value={preferences.quiet_hours_start?.slice(0, 5) ?? ""} onChange={(event) => setPreferences((current) => ({ ...current, quiet_hours_start: event.target.value || null }))} className="min-h-11 text-base sm:text-sm" /></div><div className="space-y-2"><Label htmlFor="quiet-end">Quiet hours end</Label><Input id="quiet-end" type="time" value={preferences.quiet_hours_end?.slice(0, 5) ?? ""} onChange={(event) => setPreferences((current) => ({ ...current, quiet_hours_end: event.target.value || null }))} className="min-h-11 text-base sm:text-sm" /></div></div>
          {error ? <p role="alert" className="break-words text-sm text-destructive">{error}</p> : null}{saved ? <p role="status" className="text-sm text-emerald-800">Preferences saved to your account.</p> : null}<Button disabled={busy} className="min-h-11 w-full sm:w-auto"><Save className="size-4" />{busy ? "Saving…" : "Save preferences"}</Button>
        </form></CardContent></Card>

        <Card className="min-w-0 rounded-2xl border-border shadow-none lg:col-span-2">
          <CardContent className="min-w-0 p-5 sm:p-6">
            <div className="flex items-center gap-3"><span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-secondary text-primary"><Bell className="size-5" /></span><div className="min-w-0"><h2 className="font-semibold">Notification history</h2><p className="text-sm text-muted-foreground">Notices targeted to this account appear here.</p></div></div>
            <div className="mt-4 divide-y divide-border">
              {notifications.map((notice) => {
                const source = noticeSource(notice.source_summary);
                return <article key={notice.id} className="min-w-0 py-4 first:pt-0">
                  <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="min-w-0 break-words text-sm font-semibold">{notice.title}</h3><Badge variant="outline" className="shrink-0 capitalize">{notice.status.replaceAll("_", " ")}</Badge></div>
                  <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-6 text-muted-foreground">{notice.body}</p>
                  {source ? <a href={source.url} target="_blank" rel="noreferrer" className="mt-2 inline-flex min-h-11 max-w-full items-center gap-1 break-words text-sm font-semibold text-primary underline underline-offset-4 sm:min-h-9">{source.title}<ExternalLink aria-hidden="true" className="size-3.5 shrink-0" /></a> : null}
                  <p className="mt-2 break-words text-xs text-muted-foreground">{notice.channel.replaceAll("_", " ")} · {new Date(notice.created_at).toLocaleString("en-IN")}</p>
                </article>;
              })}
              {notifications.length === 0 ? <p className="py-4 text-sm text-muted-foreground">No notices have been delivered to this account yet.</p> : null}
            </div>
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
