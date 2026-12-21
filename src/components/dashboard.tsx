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
  Flame,
  Hospital,
  LocateFixed,
  Map,
  MapPin,
  MessageCircle,
  MessageSquareWarning,
  Navigation,
  PhoneCall,
  Search,
  Shield,
  ShieldCheck,
  Siren,
  Sun,
  Wind,
} from "lucide-react";
import { AlertCard } from "@/components/alert-card";
import { BrandMark } from "@/components/brand-mark";
import { AlertDetailSheet } from "@/components/alert-detail-sheet";
import { MonitoringChart } from "@/components/monitoring-chart";
import { OfflineStatus } from "@/components/offline-status";
import { ReportSheet } from "@/components/report-sheet";
import { ResourceReadinessCard } from "@/components/resource-readiness-card";
import { ResourceRow } from "@/components/resource-row";
import { SectionHeading, TrustBadge } from "@/components/safe-ui";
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
  nearest: Navigation,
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
  const [resourceFilter, setResourceFilter] = useState<"all" | "hospital" | "police" | "fire">("all");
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
  const areaAlerts = feed?.alerts ?? [];
  const areaResources = feed?.resources ?? [];
  const nearestResource = areaResources.find((r) => r.distanceKm != null) ?? null;
  const metrics = [
    {
      kind: "air" as const,
      label: "Air quality",
      value: liveAqi?.us_aqi != null ? `${liveAqi.us_aqi}` : "—",
      note: liveAqi?.us_aqi != null
        ? `${liveAqi.band}${liveAqi.pm2_5 != null ? ` · PM2.5 ${liveAqi.pm2_5}` : ""}`
        : feed ? "Unavailable" : "Loading…",
    },
    {
      kind: "heat" as const,
      label: "Temperature",
      value: liveWeather?.temperature_c != null ? `${liveWeather.temperature_c}°C` : "—",
      note: liveWeather?.temperature_c != null
        ? `${liveWeather.condition}${liveWeather.humidity_pct != null ? ` · ${liveWeather.humidity_pct}%` : ""}`
        : feed ? "Unavailable" : "Loading…",
    },
    {
      kind: "reports" as const,
      label: "Active alerts",
      value: feed ? `${feed.alerts.length}` : "—",
      note: feed ? "Within 25 km" : "Checking…",
    },
    {
      kind: "nearest" as const,
      label: "Nearest help",
      value: nearestResource?.distanceKm != null ? `${nearestResource.distanceKm < 0.1 ? "<0.1" : nearestResource.distanceKm.toFixed(1)} km` : feed ? "None" : "—",
      note: nearestResource ? nearestResource.name : feed ? "No help within 3 km" : "Locating…",
    },
  ];
  const query = searchQuery.trim().toLocaleLowerCase();
  const matchesQuery = (...values: string[]) => !query || values.some((value) => value.toLocaleLowerCase().includes(query));
  const alerts = areaAlerts.filter((alert) => matchesQuery(alert.title, alert.detail, alert.area, alert.source, alert.label));
  const matchesResourceType = (name: string, areaText: string) => {
    if (resourceFilter === "all") return true;
    const text = `${name} ${areaText}`.toLowerCase();
    if (resourceFilter === "hospital") return text.includes("hospital") || text.includes("clinic") || text.includes("medical");
    if (resourceFilter === "police") return text.includes("police");
    return text.includes("fire") || text.includes("agnishaman");
  };
  const resources = areaResources.filter((resource) => matchesQuery(resource.name, resource.area, resource.availability) && matchesResourceType(resource.name, resource.area));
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
            <BrandMark className="size-10 shrink-0 drop-shadow-sm" />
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
                <BrandMark className="size-9 shrink-0 drop-shadow-sm lg:hidden" />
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

          {locationNote ? <p role="status" className="mx-4 mt-3 rounded-lg border border-border bg-card px-4 py-2 text-xs text-muted-foreground sm:mx-7 2xl:mx-10">{locationNote}</p> : null}

          <main id="main-content" className="w-full px-4 pb-36 pt-5 sm:px-7 sm:pt-6 xl:pb-10 2xl:px-10">
            <section id="overview" aria-labelledby="overview-title">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold uppercase tracking-[0.08em] text-primary">{liveRegion} · {activeLocation.isGps ? "live GPS" : copy.selectedArea}</p>
                  <h2 id="overview-title" className="mt-0.5 text-xl font-semibold tracking-[-0.03em] text-foreground sm:text-2xl">{liveLabel}</h2>
                </div>
                <Badge variant="outline" className="gap-1.5 border-border bg-card px-2.5 py-1 text-xs text-muted-foreground">
                  <span aria-hidden="true" className={`size-1.5 rounded-full ${feed?.live ? "bg-emerald-500" : "bg-amber-500"}`} />
                  {feed?.live ? `Live · updated ${formatDate(feed.live.fetched_at)}` : feed?.cachedAt ? `Saved · ${formatDate(feed.cachedAt)}` : "Checking live feeds…"}
                </Badge>
              </div>

              {isSevereAqi && liveAqi?.us_aqi != null ? (
                <div
                  role="alert"
                  className="mt-4 flex items-start gap-3 rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-foreground sm:px-5"
                >
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-destructive text-white">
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

              <dl className="mt-4 grid grid-cols-2 overflow-hidden rounded-lg border border-border bg-card lg:grid-cols-4">
                {metrics.map((metric, index) => {
                  const Icon = metricIcons[metric.kind];
                  const isSevereMetric = metric.kind === "air" && isSevereAqi;
                  const borderClasses =
                    index === 1
                      ? "border-l border-border"
                      : index === 2
                        ? "border-t border-border lg:border-l lg:border-t-0"
                        : index === 3
                          ? "border-l border-t border-border lg:border-t-0"
                          : "";
                  return (
                    <div
                      key={metric.label}
                      className={`flex items-center gap-3 px-4 py-3.5 sm:px-5 ${borderClasses} ${isSevereMetric ? "bg-destructive/5 ring-1 ring-inset ring-destructive/40" : ""}`}
                    >
                      <span
                        className={`flex size-9 shrink-0 items-center justify-center rounded-lg ${isSevereMetric ? "bg-destructive/15 text-destructive" : "bg-secondary text-primary"}`}
                      >
                        <Icon aria-hidden="true" className="size-4" />
                      </span>
                      <div className="min-w-0">
                        <dt className={`text-xs font-medium ${isSevereMetric ? "text-destructive" : "text-muted-foreground"}`}>{metric.label}</dt>
                        <dd className="mt-0.5 flex flex-col">
                          <span className={`text-lg font-semibold tabular-nums tracking-[-0.03em] sm:text-xl ${isSevereMetric ? "text-destructive" : "text-foreground"}`}>{metric.value}</span>
                          <span className={`truncate text-xs ${isSevereMetric ? "text-destructive/85" : "text-muted-foreground"}`}>{metric.note}</span>
                        </dd>
                      </div>
                    </div>
                  );
                })}
              </dl>

              <div className="mt-3 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
                <a href="tel:112" className={`${buttonVariants({ variant: "destructive", size: "sm" })} h-10 justify-center gap-1.5 px-4 font-semibold`}>
                  <PhoneCall aria-hidden="true" className="size-4" />
                  <span>Call 112</span>
                </a>
                <Button type="button" size="sm" onClick={() => setReportOpen(true)} className="h-10 gap-1.5 px-4">
                  <ClipboardList aria-hidden="true" className="size-4" />
                  <span>{copy.reportCondition}</span>
                </Button>
                <Button type="button" variant="outline" size="sm" onClick={() => setChatOpen(true)} className="h-10 gap-1.5 bg-card px-4">
                  <MessageCircle aria-hidden="true" className="size-4 text-primary" />
                  <span>Ask Safety AI</span>
                </Button>
                <a href="#resources" className={`${buttonVariants({ variant: "outline", size: "sm" })} h-10 justify-center gap-1.5 bg-card px-4`}>
                  <Navigation aria-hidden="true" className="size-4 text-primary" />
                  <span>Help within 3 km</span>
                </a>
              </div>
            </section>

            <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1.15fr)_minmax(380px,0.85fr)]">
              <section id="alerts" aria-labelledby="alerts-title">
                <Card className="h-full rounded-lg border border-border bg-card py-0 shadow-none">
                  <CardContent className="px-4 py-4 sm:px-5 sm:py-5">
                    <SectionHeading
                      id="alerts-title"
                      title={copy.alertsReports}
                      description="Tap any alert for full instructions and source details."
                      action={
                        <span className="text-xs font-medium tabular-nums text-muted-foreground">
                          {feed ? `${alerts.length} active` : "Loading…"}
                        </span>
                      }
                    />
                    <Tabs defaultValue="all" className="w-full">
                      <TabsList variant="line" className="h-auto min-h-9 w-full max-w-full justify-start gap-1 overflow-x-auto border-b border-border pb-1.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:h-8 sm:min-h-0 sm:pb-[3px]">
                        <TabsTrigger value="all" className="flex-none shrink-0 whitespace-nowrap px-3">{copy.all} <span className="ml-1 text-xs tabular-nums text-muted-foreground">{alerts.length}</span></TabsTrigger>
                        <TabsTrigger value="source" className="flex-none shrink-0 whitespace-nowrap px-3">{copy.sourceReplay} <span className="ml-1 text-xs tabular-nums text-muted-foreground">{sourceAlerts.length}</span></TabsTrigger>
                        <TabsTrigger value="community" className="flex-none shrink-0 whitespace-nowrap px-3">
                          {copy.localReports} <span className="ml-1 text-xs tabular-nums text-muted-foreground" aria-label={`${communityAlerts.length} approved community reports`}>{communityAlerts.length}</span>
                        </TabsTrigger>
                      </TabsList>
                      <TabsContent value="all" className="mt-3"><AlertList alerts={alerts} onOpen={setSelectedAlert} empty={query ? "No alerts match your search." : feed ? "No active alerts within 25 km." : "Loading nearby alerts…"} /></TabsContent>
                      <TabsContent value="source" className="mt-3"><AlertList alerts={sourceAlerts} onOpen={setSelectedAlert} empty={query ? "No source alerts match your search." : feed ? "No active official alerts within 25 km." : "Loading official alerts…"} /></TabsContent>
                      <TabsContent value="community" className="mt-3"><AlertList alerts={communityAlerts} onOpen={setSelectedAlert} empty={query ? "No approved community reports match your search." : feed ? "No approved community reports yet." : "Loading approved community reports…"} /></TabsContent>
                    </Tabs>
                  </CardContent>
                </Card>
              </section>

              <section id="resources" aria-labelledby="resources-title">
                <Card className="h-full rounded-lg border border-border bg-card py-0 shadow-none">
                  <CardContent className="px-4 py-4 sm:px-5 sm:py-5">
                    <SectionHeading
                      id="resources-title"
                      title={copy.nearbyResources}
                      description="Nearest hospitals, police, and fire stations within 3 km."
                      action={
                        <span className="text-xs font-medium tabular-nums text-muted-foreground">
                          {resources.length} shown
                        </span>
                      }
                    />
                    <div className="mb-3 flex flex-wrap gap-1.5" role="group" aria-label="Filter help locations">
                      {([
                        { id: "all", label: "All", icon: Building2 },
                        { id: "hospital", label: "Hospitals", icon: Hospital },
                        { id: "police", label: "Police", icon: Shield },
                        { id: "fire", label: "Fire", icon: Flame },
                      ] as const).map(({ id, label, icon: Icon }) => (
                        <button
                          key={id}
                          type="button"
                          onClick={() => setResourceFilter(id)}
                          aria-pressed={resourceFilter === id}
                          className={`inline-flex min-h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors ${
                            resourceFilter === id
                              ? "border-primary bg-primary text-primary-foreground"
                              : "border-border bg-muted/40 text-muted-foreground hover:bg-muted hover:text-foreground"
                          }`}
                        >
                          <Icon aria-hidden="true" className="size-3.5" />
                          {label}
                        </button>
                      ))}
                    </div>
                    <ul className="m-0 max-h-[420px] list-none overflow-y-auto pr-1 p-0">
                      {resources.length ? resources.map((resource) => <ResourceRow key={resource.id} resource={resource} />) : (
                        <li className="rounded-lg border border-dashed py-6 text-center text-sm text-muted-foreground">
                          {feed ? "No matching help locations within 3 km." : "Finding nearby help within 3 km…"}
                        </li>
                      )}
                    </ul>
                  </CardContent>
                </Card>
              </section>
            </div>

            <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1.25fr)_minmax(360px,0.75fr)]">
              <MonitoringChart areaLabel={liveLabel} points={liveAqi?.trend ?? []} language={language} sourceNote={liveAqi?.trend.length ? `Last ${liveAqi.trend.length} hourly readings · Open-Meteo Air Quality` : undefined} />
              <section id="map" aria-labelledby="area-view-title">
                <Card className="h-full rounded-lg border border-border bg-card py-0 shadow-none">
                  <CardContent className="px-4 py-4 sm:px-5 sm:py-5">
                    <SectionHeading id="area-view-title" title={copy.areaView} description="Your exact GPS pin with nearby help within 3 km." />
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
                        <ul className="m-0 list-none divide-y divide-border rounded-lg border border-border px-4">
                          {alerts.map((alert) => (
                            <li key={alert.id} className="py-3">
                              <button type="button" className="text-left text-sm font-semibold hover:text-primary" onClick={() => setSelectedAlert(alert)}>{alert.title}</button>
                              <div className="mt-1 text-xs text-muted-foreground">{alert.area} · {alert.source}</div>
                            </li>
                          ))}
                          {resources.map((resource) => (
                            <li key={resource.id} className="py-3">
                              <div className="text-sm font-semibold">{resource.name}</div>
                              <div className="mt-1 text-xs text-muted-foreground">{resource.area} · {resource.distanceKm != null ? `${resource.distanceKm.toFixed(1)} km · ` : ""}{resource.availability}</div>
                            </li>
                          ))}
                          {alerts.length + resources.length === 0 ? <li className="py-5 text-sm text-muted-foreground">No items match this view.</li> : null}
                        </ul>
                      </TabsContent>
                    </Tabs>
                  </CardContent>
                </Card>
              </section>
            </div>

            <div className="mt-5 grid gap-5 xl:grid-cols-2">
              <ResourceReadinessCard resources={areaResources} language={language} />
              <section aria-labelledby="follow-up-title">
                <Card className="h-full rounded-lg border border-border bg-card py-0 shadow-none">
                  <CardContent className="px-4 py-4 sm:px-5 sm:py-5">
                    <SectionHeading
                      id="follow-up-title"
                      title={copy.suggestedFollowUp}
                      description={copy.followUpDescription}
                    />
                    <div className="flex gap-3 rounded-lg border border-border bg-muted/25 p-4">
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-secondary text-primary"><ClipboardList aria-hidden="true" className="size-4" /></span>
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
