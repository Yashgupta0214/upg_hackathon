"use client";

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Bell,
  Building2,
  ChevronRight,
  ClipboardList,
  LocateFixed,
  Map,
  MapPin,
  MessageCircle,
  MessageSquareWarning,
  PhoneCall,
  Search,
  ShieldCheck,
  Siren,
  Sun,
  Wind,
} from "lucide-react";
import { AlertCard } from "@/components/alert-card";
import { AlertDetailSheet } from "@/components/alert-detail-sheet";
import { DailyBriefingCard } from "@/components/daily-briefing-card";
import { MonitoringChart } from "@/components/monitoring-chart";
import { OfflineStatus } from "@/components/offline-status";
import { ReportSheet } from "@/components/report-sheet";
import { ResourceReadinessCard } from "@/components/resource-readiness-card";
import { ResourceRow } from "@/components/resource-row";
import { DemoNotice, SectionHeading, TrustBadge } from "@/components/safe-ui";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { demoAreas, type AreaKey, type DemoAlert } from "@/lib/demo-data";
import { translations, type Language } from "@/lib/translations";
import { getLanguageServerSnapshot, getLanguageSnapshot, saveLanguage, subscribeToLanguage } from "@/lib/language-store";
import { apiData, formatDate, isOperator, isVerifier, type Profile } from "@/lib/api-client";
import { loadResidentData, presetAreas, type ResidentLocation } from "@/lib/resident-data";
import { GroundedHelp } from "@/components/grounded-help";
import { MapPreview } from "@/components/map-preview";
import { NotificationInbox } from "@/components/notification-inbox";

const AQI_ALERT_THRESHOLD = 250;

const navigation = [
  { href: "#overview", key: "overview", icon: Activity },
  { href: "#alerts", key: "alertsReports", icon: Bell },
  { href: "#map", key: "areaView", icon: Map },
  { href: "#resources", key: "localResources", icon: Building2 },
] as const;

type Copy = (typeof translations)[Language];

const metricIcons = {
  air: Wind,
  heat: Sun,
  reports: MessageSquareWarning,
};

function NavigationLinks({
  mobile = false,
  activeHref,
  onNavigate,
  copy,
}: {
  mobile?: boolean;
  activeHref: string;
  onNavigate: (href: string) => void;
  copy: Copy;
}) {
  return (
    <nav aria-label="Primary navigation" className={mobile ? "grid w-full min-w-0 grid-cols-4 gap-1" : "space-y-1"}>
      {navigation.map(({ href, key, icon: Icon }) => (
        <a
          key={href}
          href={href}
          aria-current={activeHref === href ? "page" : undefined}
          onClick={() => onNavigate(href)}
          className={
            mobile
              ? `flex min-h-11 min-w-0 flex-col items-center justify-center gap-1 rounded-xl px-0.5 py-1 text-center text-[0.65rem] font-semibold leading-3 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${activeHref === href ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground"}`
              : `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sidebar-ring ${activeHref === href ? "bg-sidebar-primary text-sidebar-primary-foreground" : "text-sidebar-foreground/75 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"}`
          }
        >
          <Icon aria-hidden="true" className={mobile ? "size-4" : "size-4 shrink-0"} />
          <span className={mobile ? "block max-w-full break-words" : ""}>{copy[key]}</span>
        </a>
      ))}
    </nav>
  );
}

function AlertList({ alerts, empty, onOpen }: { alerts: DemoAlert[]; empty: string; onOpen: (alert: DemoAlert) => void }) {
  if (alerts.length === 0) {
    return <p className="rounded-lg border border-dashed px-4 py-6 text-sm text-muted-foreground">{empty}</p>;
  }

  return (
    <div className="space-y-3">
      {alerts.map((alert) => <AlertCard key={alert.id} alert={alert} onOpen={onOpen} />)}
    </div>
  );
}

function DashboardSearch({ value, onChange, placeholder }: { value: string; onChange: (value: string) => void; placeholder: string }) {
  return (
    <div className="relative">
      <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        aria-label={placeholder}
        className="h-11 rounded-lg border-border bg-muted/60 pl-9 text-sm"
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        type="search"
        value={value}
      />
    </div>
  );
}

export function Dashboard() {
  const [areaKey, setAreaKey] = useState<AreaKey>("delhi");
  const [activeLocation, setActiveLocation] = useState<ResidentLocation>(presetAreas.delhi);
  const [locating, setLocating] = useState(false);
  const [locationNote, setLocationNote] = useState<string>("");
  const [reportOpen, setReportOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [selectedAlert, setSelectedAlert] = useState<DemoAlert | null>(null);
  const [activeHref, setActiveHref] = useState("#overview");
  const [searchQuery, setSearchQuery] = useState("");
  const [profile, setProfile] = useState<Profile | null>(null);
  const [feed, setFeed] = useState<Awaited<ReturnType<typeof loadResidentData>> | null>(null);
  const language = useSyncExternalStore(subscribeToLanguage, getLanguageSnapshot, getLanguageServerSnapshot);
  const copy = translations[language];

  function detectLocation(silent = false) {
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      if (!silent) setLocationNote("Geolocation is unavailable in this browser. Pick an area above.");
      return;
    }
    setLocating(true);
    if (!silent) setLocationNote("");
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const lat = Number(position.coords.latitude.toFixed(4));
        const lon = Number(position.coords.longitude.toFixed(4));
        setActiveLocation({
          key: `gps-${lat.toFixed(2)}-${lon.toFixed(2)}`,
          lat,
          lon,
          fallbackLabel: `${lat.toFixed(3)}, ${lon.toFixed(3)}`,
          isGps: true,
        });
        setLocationNote("");
        setLocating(false);
      },
      () => {
        setLocating(false);
        if (!silent) setLocationNote("Location permission denied. Showing the selected area instead.");
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60_000 },
    );
  }

  useEffect(() => {
    document.documentElement.lang = language === "en" ? "en-IN" : language === "hi" ? "hi-IN" : "mr-IN";
  }, [language]);

  useEffect(() => {
    detectLocation(true);
  }, []);

  useEffect(() => {
    let active = true;
    let inFlight = false;
    void apiData<Profile>("/api/v1/me").then((user) => { if (active) setProfile(user); }).catch(() => { if (active) setProfile(null); });
    setFeed(null);
    const refresh = () => {
      if (inFlight) return;
      inFlight = true;
      void loadResidentData(activeLocation)
        .then((data) => { if (active) setFeed(data); })
        .finally(() => { inFlight = false; });
    };
    refresh();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") refresh();
    }, 5_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [activeLocation]);

  function changeLanguage(value: string) {
    if (value !== "en" && value !== "hi" && value !== "mr") return;
    saveLanguage(value);
  }

  const area = demoAreas[areaKey];
  const liveLabel = feed?.live?.location.label || (activeLocation.isGps ? activeLocation.fallbackLabel : area.label);
  const liveRegion = feed?.live?.location.region || (activeLocation.isGps ? "Current location" : area.region);
  const liveWeather = feed?.live?.weather ?? null;
  const liveAqi = feed?.live?.air_quality ?? null;
  const isSevereAqi = liveAqi?.us_aqi != null && liveAqi.us_aqi > AQI_ALERT_THRESHOLD;
  const aqiAlertPayload = isSevereAqi && liveAqi?.us_aqi != null
    ? {
        aqi: liveAqi.us_aqi,
        band: liveAqi.band,
        pm2_5: liveAqi.pm2_5,
        areaLabel: liveLabel,
        locationKey: activeLocation.key,
      }
    : null;
  const liveArea = {
    ...area,
    label: liveLabel,
    region: liveRegion,
    introduction: liveWeather || liveAqi
      ? `Real-time conditions for ${liveLabel} from Open-Meteo, combined with active Surakshit SOS alerts within 25 km and help locations within 3 km.`
      : `Loading live weather, air quality, and nearby Surakshit SOS alerts for ${liveLabel}.`,
  };
  const metrics = [
    {
      kind: "air" as const,
      label: "Air quality",
      value: liveAqi?.us_aqi != null ? `${liveAqi.us_aqi}` : "—",
      note: liveAqi?.us_aqi != null
        ? `US AQI · ${liveAqi.band}${liveAqi.pm2_5 != null ? ` · PM2.5 ${liveAqi.pm2_5}` : ""}`
        : feed ? "Unavailable right now" : "Loading live AQI…",
    },
    {
      kind: "heat" as const,
      label: "Temperature",
      value: liveWeather?.temperature_c != null ? `${liveWeather.temperature_c}°C` : "—",
      note: liveWeather?.temperature_c != null
        ? `${liveWeather.condition}${liveWeather.humidity_pct != null ? ` · ${liveWeather.humidity_pct}% humidity` : ""}`
        : feed ? "Unavailable right now" : "Loading live weather…",
    },
    {
      kind: "reports" as const,
      label: "Nearby alerts",
      value: feed ? `${feed.alerts.length}` : "—",
      note: feed ? "Active records within 25 km" : "Checking nearby alerts…",
    },
  ];
  const query = searchQuery.trim().toLocaleLowerCase();
  const matchesQuery = (...values: string[]) => !query || values.some((value) => value.toLocaleLowerCase().includes(query));
  const areaAlerts = feed?.alerts ?? [];
  const areaResources = feed?.resources ?? [];
  const alerts = areaAlerts.filter((alert) => matchesQuery(alert.title, alert.detail, alert.area, alert.source, alert.label));
  const resources = areaResources.filter((resource) => matchesQuery(resource.name, resource.area, resource.availability));
  const sourceAlerts = alerts.filter((alert) => alert.category === "source");
  const communityAlerts = alerts.filter((alert) => alert.category === "community");

  return (
    <div className="min-h-svh w-full overflow-x-clip bg-background">
      <a
        href="#main-content"
        className="sr-only z-50 rounded-md bg-primary px-4 py-3 text-primary-foreground focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        Skip to main content
      </a>
      <div className="flex min-h-svh w-full bg-background">
        <aside className="sticky top-0 hidden h-svh w-[268px] shrink-0 flex-col border-r border-sidebar-border bg-sidebar px-4 py-6 text-sidebar-foreground xl:flex">
          <a href="#overview" className="flex items-center gap-3 rounded-lg px-2 py-1 focus-visible:outline-2 focus-visible:outline-sidebar-ring">
            <span className="flex size-10 items-center justify-center rounded-xl bg-sidebar-primary text-sidebar-primary-foreground">
              <ShieldCheck aria-hidden="true" className="size-5" />
            </span>
            <span className="min-w-0">
              <span className="block text-lg font-semibold tracking-[-0.03em]">Surakshit SOS</span>
              <span className="block text-xs text-sidebar-foreground/65">Local safety, clearly</span>
            </span>
          </a>

          <div className="mt-8 px-1">
            <DashboardSearch value={searchQuery} onChange={setSearchQuery} placeholder={copy.search} />
          </div>

          <div className="mt-8 px-3 text-[0.68rem] font-bold uppercase tracking-[0.14em] text-muted-foreground">
            {copy.safetyDesk}
          </div>
          <div className="mt-2">
            <NavigationLinks activeHref={activeHref} onNavigate={setActiveHref} copy={copy} />
          </div>

          <div className="mt-8 px-3 text-[0.68rem] font-bold uppercase tracking-[0.14em] text-muted-foreground">{copy.operations}</div>
          <nav aria-label={copy.operations} className="mt-2 space-y-1">
            <Link href="/reports" className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-semibold text-sidebar-foreground/75 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:outline-2 focus-visible:outline-sidebar-ring"><ClipboardList aria-hidden="true" className="size-4" />{copy.residentReports}</Link>
            <button type="button" onClick={() => setChatOpen(true)} className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-semibold text-sidebar-foreground/75 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:outline-2 focus-visible:outline-sidebar-ring"><MessageCircle aria-hidden="true" className="size-4 text-primary" />Ask Surakshit SOS</button>
            <Link href="/responder" className="flex items-center gap-3 rounded-lg border border-primary/25 bg-primary/5 px-3 py-2.5 text-sm font-semibold text-foreground transition-colors hover:bg-primary/10 focus-visible:outline-2 focus-visible:outline-sidebar-ring"><Siren aria-hidden="true" className="size-4 text-primary" />Police &amp; Fire</Link>
            <Link href="/admin" className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-semibold text-sidebar-foreground/75 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:outline-2 focus-visible:outline-sidebar-ring"><ShieldCheck aria-hidden="true" className="size-4" />Admin desk</Link>
            {profile && isVerifier(profile.role) ? <Link href="/verifier" className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-semibold text-sidebar-foreground/75 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:outline-2 focus-visible:outline-sidebar-ring"><ShieldCheck aria-hidden="true" className="size-4" />{copy.verifierTasks}</Link> : null}
            {profile && isOperator(profile.role) ? <Link href="/admin" className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-semibold text-sidebar-foreground/75 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:outline-2 focus-visible:outline-sidebar-ring"><Activity aria-hidden="true" className="size-4" />{copy.reviewQueue}</Link> : null}
          </nav>

          <div className="mt-auto pt-8">
            <div className="rounded-2xl border border-border bg-secondary/60 p-4">
              <p className="text-xs font-bold uppercase tracking-[0.08em] text-muted-foreground">
                {copy.urgentHelp}
              </p>
              <a
                href="tel:112"
                className="mt-3 flex items-center gap-2 text-sm font-semibold text-foreground hover:text-primary focus-visible:outline-2 focus-visible:outline-ring"
              >
                <PhoneCall aria-hidden="true" className="size-4" />
                {copy.call112}
                <ArrowUpRight aria-hidden="true" className="ml-auto size-3.5" />
              </a>
              <p className="mt-2 text-xs leading-5 text-muted-foreground">
                {copy.noDispatch}
              </p>
            </div>
            <div className="mt-5 flex items-center gap-2 px-2 text-xs text-muted-foreground">
              <span aria-hidden="true" className="size-1.5 rounded-full bg-emerald-400" />
              {copy.prototype}
            </div>
          </div>
        </aside>

        <div className="min-w-0 flex-1 bg-background">
          <header className="border-b border-border bg-card px-4 py-4 sm:px-7 2xl:px-10">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground lg:hidden">
                  <ShieldCheck aria-hidden="true" className="size-5" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-semibold uppercase tracking-[0.1em] text-muted-foreground">
                    Surakshit SOS / {copy.safetyDesk}
                  </p>
                  <h1 className="mt-0.5 truncate text-xl font-semibold tracking-[-0.03em] sm:text-2xl">
                    {liveLabel} safety overview
                  </h1>
                </div>
              </div>
              <div className="grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center sm:justify-end sm:gap-3">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  aria-label={locating ? "Locating…" : "Use my location"}
                  onClick={() => detectLocation(false)}
                  disabled={locating}
                  className="h-10 gap-1.5 px-3"
                >
                  <LocateFixed aria-hidden="true" className="size-4 text-primary" />
                  <span className="hidden sm:inline">{locating ? "Locating…" : "Use my location"}</span>
                </Button>
                <Select
                  value={activeLocation.isGps ? "gps" : areaKey}
                  onValueChange={(value) => {
                    if (value === "delhi" || value === "north-maharashtra") {
                      setAreaKey(value);
                      setActiveLocation(presetAreas[value]);
                      setLocationNote("");
                    }
                  }}
                >
                  <SelectTrigger aria-label="Choose location" className="h-10 w-full min-w-0 bg-background sm:w-auto sm:min-w-48">
                    <MapPin aria-hidden="true" className="size-4 text-primary" />
                    <SelectValue placeholder="Choose area" />
                  </SelectTrigger>
                  <SelectContent align="end">
                    <SelectGroup>
                      <SelectLabel>Locations</SelectLabel>
                      {activeLocation.isGps ? <SelectItem value="gps">{liveLabel} (GPS)</SelectItem> : null}
                      <SelectItem value="delhi">South Delhi</SelectItem>
                      <SelectItem value="north-maharashtra">North Maharashtra</SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
                <Select value={language} onValueChange={(value) => { if (value) changeLanguage(value); }}>
                  <SelectTrigger aria-label={copy.language} className="h-10 w-24 shrink-0 bg-background">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent align="end">
                    <SelectItem value="en">English</SelectItem>
                    <SelectItem value="hi">हिन्दी</SelectItem>
                    <SelectItem value="mr">मराठी</SelectItem>
                  </SelectContent>
                </Select>
                <div className="col-span-3 flex min-w-0 items-center gap-2 sm:contents">
                  <Link href={profile ? "/account" : "/sign-in"} className={`${buttonVariants({ variant: "outline", size: "sm" })} h-10 min-w-0 flex-1 justify-center truncate px-3 sm:flex-none sm:px-4`}>{profile ? profile.display_name : "Sign in"}</Link>
                  <Button aria-label={copy.reportCondition} onClick={() => setReportOpen(true)} className="h-10 shrink-0 gap-2 px-3 sm:px-4">
                    <ClipboardList aria-hidden="true" className="size-4 shrink-0" />
                    <span className="truncate sm:inline">{copy.reportCondition}</span>
                  </Button>
                </div>
              </div>
            </div>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                <OfflineStatus language={language} cachedAt={feed?.cachedAt} />
              </div>
            <div className="mt-4 xl:hidden">
              <DashboardSearch value={searchQuery} onChange={setSearchQuery} placeholder={copy.search} />
            </div>
            <nav aria-label={copy.operations} className={`mt-3 flex flex-wrap gap-1.5 sm:grid sm:gap-1 xl:hidden ${profile && isOperator(profile.role) ? "sm:grid-cols-5" : profile && isVerifier(profile.role) ? "sm:grid-cols-4" : "sm:grid-cols-3"}`}>
              <Link href="/reports" className="inline-flex min-h-11 flex-1 basis-[calc(50%-0.25rem)] items-center justify-center rounded-lg px-2.5 py-2 text-center text-xs font-medium leading-tight text-muted-foreground hover:bg-muted sm:min-h-0 sm:flex-none sm:basis-auto sm:px-2">{copy.residentReports}</Link>
              <Link href="/responder" className="inline-flex min-h-11 flex-1 basis-[calc(50%-0.25rem)] items-center justify-center gap-1 rounded-lg border border-primary/25 bg-primary/5 px-2.5 py-2 text-center text-xs font-semibold leading-tight text-foreground hover:bg-primary/10 sm:min-h-0 sm:flex-none sm:basis-auto sm:px-2"><Siren aria-hidden="true" className="size-3.5 shrink-0 text-primary" />Police &amp; Fire</Link>
              {profile && isVerifier(profile.role) ? <Link href="/verifier" className="inline-flex min-h-11 flex-1 basis-[calc(50%-0.25rem)] items-center justify-center rounded-lg px-2.5 py-2 text-center text-xs font-medium leading-tight text-muted-foreground hover:bg-muted sm:min-h-0 sm:flex-none sm:basis-auto sm:px-2">{copy.verifierTasks}</Link> : null}
              {profile && isOperator(profile.role) ? <Link href="/admin" className="inline-flex min-h-11 flex-1 basis-[calc(50%-0.25rem)] items-center justify-center rounded-lg px-2.5 py-2 text-center text-xs font-medium leading-tight text-muted-foreground hover:bg-muted sm:min-h-0 sm:flex-none sm:basis-auto sm:px-2">{copy.reviewQueue}</Link> : null}
              <Link href={profile ? "/account" : "/sign-in"} className="inline-flex min-h-11 flex-1 basis-[calc(50%-0.25rem)] items-center justify-center rounded-lg px-2.5 py-2 text-center text-xs font-medium leading-tight text-muted-foreground hover:bg-muted sm:min-h-0 sm:flex-none sm:basis-auto sm:px-2">{profile ? "Account" : "Sign in"}</Link>
            </nav>
          </header>

          <NotificationInbox userId={profile?.id} aqiAlert={aqiAlertPayload} />

          {locationNote ? <p role="status" className="mx-4 mt-3 rounded-xl border border-border bg-card px-4 py-2 text-xs text-muted-foreground sm:mx-7 2xl:mx-10">{locationNote}</p> : null}
          <DemoNotice label={feed?.live ? "Live" : feed?.apiConnected ? "API connected" : feed?.cachedAt ? "Saved snapshot" : "Loading…"} message={feed?.live ? `${liveLabel}${feed.live.fetched_at ? ` · updated ${formatDate(feed.live.fetched_at)}` : ""}` : feed?.cachedAt ? `Saved ${formatDate(feed.cachedAt)} · may be outdated` : "Loading live data…"} />

          <main id="main-content" className="w-full px-4 pb-36 pt-5 sm:px-7 sm:pt-7 xl:pb-10 2xl:px-10">
            <section id="overview" aria-labelledby="overview-title">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <p className="text-sm font-medium text-primary">{liveRegion} · {activeLocation.isGps ? "live GPS location" : copy.selectedArea}</p>
                  <h2 id="overview-title" className="mt-1 text-xl font-semibold tracking-[-0.035em] text-foreground sm:text-2xl">{copy.areaConditions}</h2>
                  <p className="mt-1 max-w-2xl text-sm leading-6 text-muted-foreground">{liveArea.introduction}</p>
                </div>
                <Badge variant="outline" className="border-border bg-card px-3 py-1.5 text-xs text-muted-foreground">{feed?.live ? "Live · Open-Meteo" : "Checking live feeds"}</Badge>
              </div>

              {isSevereAqi && liveAqi?.us_aqi != null ? (
                <div
                  role="alert"
                  className="mt-4 flex items-start gap-3 rounded-2xl border border-destructive/40 bg-destructive/10 px-4 py-3.5 text-foreground sm:px-5"
                >
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-destructive text-white">
                    <AlertTriangle aria-hidden="true" className="size-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-destructive">
                      Severe air quality alert — US AQI {liveAqi.us_aqi} ({liveAqi.band})
                    </p>
                    <p className="mt-0.5 text-xs leading-5 text-foreground/85 sm:text-sm">
                      {liveLabel}
                      {liveAqi.pm2_5 != null ? ` · PM2.5 ${liveAqi.pm2_5} µg/m³` : ""}
                      {" · "}Stay indoors, keep windows closed, wear an N95 mask outdoors, and limit exertion.{" "}
                      <a href="tel:112" className="font-semibold text-destructive underline underline-offset-2">
                        Call 112
                      </a>{" "}
                      if experiencing severe breathing difficulty.
                    </p>
                  </div>
                </div>
              ) : null}

              <dl className="mt-5 grid overflow-hidden rounded-2xl border border-border bg-card sm:grid-cols-3">
                {metrics.map((metric, index) => {
                  const Icon = metricIcons[metric.kind];
                  const isSevereMetric = metric.kind === "air" && isSevereAqi;
                  return (
                    <div
                      key={metric.label}
                      className={`flex items-center gap-3 px-4 py-4 sm:px-5 ${index > 0 ? "border-t sm:border-l sm:border-t-0" : ""} ${isSevereMetric ? "bg-destructive/5 ring-1 ring-inset ring-destructive/40" : ""}`}
                    >
                      <span
                        className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${isSevereMetric ? "bg-destructive/15 text-destructive" : "bg-secondary text-primary"}`}
                      >
                        <Icon aria-hidden="true" className="size-4" />
                      </span>
                      <div className="min-w-0">
                        <dt className={`text-xs font-medium ${isSevereMetric ? "text-destructive" : "text-muted-foreground"}`}>{metric.label}</dt>
                        <dd className="mt-0.5 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                          <span className={`text-xl font-semibold tracking-[-0.03em] ${isSevereMetric ? "text-destructive" : "text-foreground"}`}>{metric.value}</span>
                          <span className={`text-xs ${isSevereMetric ? "text-destructive/85" : "text-muted-foreground"}`}>{metric.note}</span>
                        </dd>
                      </div>
                    </div>
                  );
                })}
              </dl>
            </section>

            <DailyBriefingCard area={liveArea} metrics={metrics} alertCount={alerts.length} title={copy.dailyBriefing} note={feed?.live ? `Live summary · ${liveLabel}` : "Loading live summary…"} />
            <section id="assistant" aria-label="Surakshit SOS Safety Assistant" className="mt-5">
              <GroundedHelp language={language === "hi" ? "hi-IN" : language === "mr" ? "mr-IN" : "en-IN"} />
            </section>

            <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1.45fr)_minmax(340px,0.75fr)]">
              <MonitoringChart areaLabel={liveLabel} points={liveAqi?.trend ?? []} language={language} sourceNote={liveAqi?.trend.length ? `Last ${liveAqi.trend.length} hourly readings · Open-Meteo Air Quality` : undefined} />
              <ResourceReadinessCard resources={resources} language={language} />
            </div>

            <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1.1fr)_minmax(380px,0.9fr)]">
              <section id="alerts" aria-labelledby="alerts-title">
                <Card className="h-full rounded-2xl border border-border bg-card py-0 shadow-none">
                  <CardContent className="px-5 py-5 sm:px-6">
                    <SectionHeading
                      id="alerts-title"
                      title={copy.alertsReports}
                      description={copy.alertsDescription}
                      action={
                        <span className="text-xs font-medium text-muted-foreground">
                          {feed
                            ? `${alerts.length} active ${alerts.length === 1 ? "item" : "items"} · ${communityAlerts.length} approved ${communityAlerts.length === 1 ? "report" : "reports"}`
                            : "Loading…"}
                        </span>
                      }
                    />
                    <Tabs defaultValue="all" className="w-full">
                      <TabsList variant="line" className="h-auto min-h-10 w-full max-w-full justify-start gap-1 overflow-x-auto border-b border-border pb-1.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:h-8 sm:min-h-0 sm:pb-[3px]">
                        <TabsTrigger value="all" className="flex-none shrink-0 whitespace-nowrap px-3">{copy.all} <span className="ml-1 text-xs text-muted-foreground">{alerts.length}</span></TabsTrigger>
                        <TabsTrigger value="source" className="flex-none shrink-0 whitespace-nowrap px-3">{copy.sourceReplay} <span className="ml-1 text-xs text-muted-foreground">{sourceAlerts.length}</span></TabsTrigger>
                        <TabsTrigger value="community" className="flex-none shrink-0 whitespace-nowrap px-3">
                          {copy.localReports} <span className="ml-1 text-xs text-muted-foreground" aria-label={`${communityAlerts.length} approved community reports`}>{communityAlerts.length}</span>
                        </TabsTrigger>
                      </TabsList>
                      <TabsContent value="all" className="mt-4"><AlertList alerts={alerts} onOpen={setSelectedAlert} empty={query ? "No alerts match your search." : feed ? "No active alerts within 25 km." : "Loading nearby alerts…"} /></TabsContent>
                      <TabsContent value="source" className="mt-4"><AlertList alerts={sourceAlerts} onOpen={setSelectedAlert} empty={query ? "No source alerts match your search." : feed ? "No active official alerts within 25 km." : "Loading official alerts…"} /></TabsContent>
                      <TabsContent value="community" className="mt-4"><AlertList alerts={communityAlerts} onOpen={setSelectedAlert} empty={query ? "No approved community reports match your search." : feed ? "No approved community reports yet." : "Loading approved community reports…"} /></TabsContent>
                    </Tabs>
                  </CardContent>
                </Card>
              </section>

              <section id="resources" aria-labelledby="resources-title">
                <Card className="h-full rounded-2xl border border-border bg-card py-0 shadow-none">
                  <CardContent className="px-5 py-5 sm:px-6">
                    <SectionHeading id="resources-title" title={copy.nearbyResources} description={copy.resourcesDescription} />
                    <ul className="m-0 list-none p-0">
                      {resources.length ? resources.map((resource) => <ResourceRow key={resource.id} resource={resource} />) : (
                        <li className="py-6 text-sm text-muted-foreground">No resources match your search.</li>
                      )}
                    </ul>
                  </CardContent>
                </Card>
              </section>
            </div>

            <div className="mt-5 grid gap-5 xl:grid-cols-2">
              <section id="map" aria-labelledby="area-view-title">
                <Card className="h-full rounded-2xl border border-border bg-card py-0 shadow-none">
                  <CardContent className="px-5 py-5 sm:px-6">
                    <SectionHeading id="area-view-title" title={copy.areaView} description={copy.mapDescription} />
                    <Tabs defaultValue="map" className="w-full">
                      <TabsList aria-label="Choose map or list view" className="mb-3">
                        <TabsTrigger value="map">{copy.mapView}</TabsTrigger>
                        <TabsTrigger value="list">{copy.listView}</TabsTrigger>
                      </TabsList>
                      <TabsContent value="map">
                        <MapPreview
                          center={{ latitude: activeLocation.lat, longitude: activeLocation.lon }}
                          config={feed?.mapConfig ?? null}
                          features={feed?.mapFeatures ?? []}
                          label={liveLabel}
                          isGps={activeLocation.isGps}
                        />
                      </TabsContent>
                      <TabsContent value="list">
                        <ul className="m-0 list-none divide-y divide-border rounded-xl border border-border px-4">
                          {alerts.map((alert) => (
                            <li key={alert.id} className="py-3">
                              <button type="button" className="text-left text-sm font-semibold hover:text-primary" onClick={() => setSelectedAlert(alert)}>{alert.title}</button>
                              <div className="mt-1 text-xs text-muted-foreground">{alert.area} · {alert.source}</div>
                            </li>
                          ))}
                          {resources.map((resource) => (
                            <li key={resource.id} className="py-3">
                              <div className="text-sm font-semibold">{resource.name}</div>
                              <div className="mt-1 text-xs text-muted-foreground">{resource.area} · {resource.availability} · checked {resource.lastChecked}</div>
                            </li>
                          ))}
                          {alerts.length + resources.length === 0 ? <li className="py-5 text-sm text-muted-foreground">No sample information is available for this search.</li> : null}
                        </ul>
                      </TabsContent>
                    </Tabs>
                  </CardContent>
                </Card>
              </section>

              <section aria-labelledby="follow-up-title">
                <Card className="h-full rounded-2xl border border-border bg-card py-0 shadow-none">
                  <CardContent className="px-5 py-5 sm:px-6">
                    <SectionHeading
                      id="follow-up-title"
                      title={copy.suggestedFollowUp}
                      description={copy.followUpDescription}
                    />
                    <div className="flex gap-3 rounded-xl border border-border bg-background p-4">
                      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-secondary text-primary"><ClipboardList aria-hidden="true" className="size-4" /></span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <h3 className="text-sm font-semibold">{area.followUp.title}</h3>
                          <TrustBadge status="demo" label="Suggestion · demo" />
                        </div>
                        <p className="mt-1.5 text-sm leading-6 text-muted-foreground">{area.followUp.detail}</p>
                        <p className="mt-2 text-xs font-medium text-muted-foreground">{area.followUp.owner}</p>
                      </div>
                    </div>
                    <a href="#resources" className={`${buttonVariants({ variant: "outline", size: "sm" })} mt-4`}>
                      {copy.reviewResources} <ChevronRight aria-hidden="true" className="size-4" />
                    </a>
                  </CardContent>
                </Card>
              </section>
            </div>

            <footer className="mt-8 flex flex-col gap-2 border-t border-border pt-5 text-xs leading-5 text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
              <span>Surakshit SOS · Weather and air quality from <a href="https://open-meteo.com/" target="_blank" rel="noreferrer" className="underline underline-offset-4 hover:text-primary">Open-Meteo</a>. Local alerts and resources come from the Surakshit SOS API.</span>
              <a href="tel:112" className="inline-flex w-fit items-center gap-1.5 font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
                <PhoneCall aria-hidden="true" className="size-3.5" />
                Call 112 for emergency assistance
              </a>
            </footer>
          </main>
        </div>
      </div>
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] xl:hidden">
        <NavigationLinks mobile activeHref={activeHref} onNavigate={setActiveHref} copy={copy} />
      </div>
      <ReportSheet open={reportOpen} onOpenChange={setReportOpen} areaLabel={liveLabel} language={language} />
      <AlertDetailSheet alert={selectedAlert} onOpenChange={(open) => { if (!open) setSelectedAlert(null); }} />
      <button
        type="button"
        onClick={() => setChatOpen(true)}
        aria-label="Open Surakshit SOS Safety Assistant"
        className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] right-4 z-40 inline-flex h-11 items-center gap-2 rounded-lg bg-primary px-3.5 text-xs font-semibold text-primary-foreground shadow-lg transition-transform hover:scale-[1.02] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:h-12 sm:px-4 sm:text-sm xl:bottom-6 xl:right-6"
      >
        <MessageCircle aria-hidden="true" className="size-4 sm:size-5" />
        <span>Ask Surakshit SOS</span>
      </button>
      <Sheet open={chatOpen} onOpenChange={setChatOpen}>
        <SheetContent side="right" className="flex w-full flex-col gap-0 p-4 sm:max-w-md sm:p-5">
          <SheetHeader className="sr-only">
            <SheetTitle>Surakshit SOS Safety Assistant</SheetTitle>
          </SheetHeader>
          <div className="min-h-0 flex-1 pt-6">
            <GroundedHelp language={language === "hi" ? "hi-IN" : language === "mr" ? "mr-IN" : "en-IN"} variant="drawer" />
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
