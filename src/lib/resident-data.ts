import type { DemoAlert, DemoResource, AreaKey } from "@/lib/demo-data";
import { apiData, formatDate } from "@/lib/api-client";

type ApiAlert = { id: string; hazard_type: string; headline: string; description?: string | null; instruction?: string | null; issuer?: string | null; source_url?: string | null; status: string; issued_at?: string | null; expires_at?: string | null; updated_at?: string | null };
type ApiResource = { id: string; name: string; resource_type: string; address?: string | null; availability: string; availability_note?: string | null; last_verified_at?: string | null; updated_at?: string | null };
export type SafetyObservation = { metric: string; value_numeric?: number | null; value_text?: string | null; unit?: string | null; observed_at?: string | null; station?: string | null; source_url?: string | null; is_test?: boolean };
export type MapFeature = { id?: string; geometry?: { type: string; coordinates: unknown }; properties?: { headline?: string; hazard_type?: string; severity?: string } };
export type MapConfig = { tile_url: string; attribution: string; attribution_url: string };
export type ApiDashboard = { alerts: Array<{ id: string; hazard_type?: string; headline?: string; instruction?: string | null; severity?: string; status?: string; source_url?: string | null; issued_at?: string | null; expires_at?: string | null }>; resources: ApiResource[]; observations: SafetyObservation[] };

export type LiveConditions = {
  location: {
    latitude: number;
    longitude: number;
    label: string | null;
    locality: string | null;
    region: string | null;
    source: string | null;
  };
  weather: {
    temperature_c: number | null;
    feels_like_c: number | null;
    humidity_pct: number | null;
    wind_kmh: number | null;
    condition: string;
    observed_at: string | null;
    source: string;
    source_url: string;
  } | null;
  air_quality: {
    us_aqi: number | null;
    band: string;
    pm2_5: number | null;
    pm10: number | null;
    observed_at: string | null;
    source: string;
    source_url: string;
    trend: Array<{ time: string; label: string; value: number }>;
  } | null;
  fetched_at: string;
};

export type ResidentLocation = {
  key: string;
  lat: number;
  lon: number;
  fallbackLabel: string;
  isGps: boolean;
};

export type ResidentFeed = {
  alerts: DemoAlert[];
  resources: DemoResource[];
  apiConnected: boolean;
  observations: SafetyObservation[];
  live: LiveConditions | null;
  mapFeatures: MapFeature[];
  mapConfig: MapConfig | null;
  mapCenter: { latitude: number; longitude: number };
  cachedAt?: string;
};

type SavedResidentFeed = Omit<ResidentFeed, "apiConnected" | "cachedAt"> & { version: 2; cachedAt: string };
const RESIDENT_CACHE_MAX_AGE_MS = 24 * 60 * 60 * 1_000;
const cacheKey = (key: string) => `safesos-resident-snapshot-v2:${key}`;

function saveResidentFeed(key: string, feed: Omit<ResidentFeed, "apiConnected" | "cachedAt">): string | undefined {
  const cachedAt = new Date().toISOString();
  try {
    const saved: SavedResidentFeed = { ...feed, version: 2, cachedAt };
    window.localStorage.setItem(cacheKey(key), JSON.stringify(saved));
    return cachedAt;
  } catch {
    return undefined;
  }
}

function readResidentFeed(key: string): ResidentFeed | null {
  try {
    const raw = window.localStorage.getItem(cacheKey(key));
    if (!raw) return null;
    const saved: unknown = JSON.parse(raw);
    if (!saved || typeof saved !== "object") return null;
    const candidate = saved as Partial<SavedResidentFeed>;
    const cachedAt = typeof candidate.cachedAt === "string" ? Date.parse(candidate.cachedAt) : NaN;
    if (candidate.version !== 2 || !Number.isFinite(cachedAt) || Date.now() - cachedAt > RESIDENT_CACHE_MAX_AGE_MS || cachedAt > Date.now() + 60_000) return null;
    if (!Array.isArray(candidate.alerts) || !Array.isArray(candidate.resources) || !Array.isArray(candidate.observations) || !Array.isArray(candidate.mapFeatures)) return null;
    return { ...candidate, live: candidate.live ?? null, apiConnected: false, cachedAt: new Date(cachedAt).toISOString() } as ResidentFeed;
  } catch {
    return null;
  }
}

export const presetAreas: Record<AreaKey, ResidentLocation> = {
  delhi: { key: "delhi", lat: 28.5245, lon: 77.2066, fallbackLabel: "South Delhi", isGps: false },
  "north-maharashtra": { key: "north-maharashtra", lat: 20.0063, lon: 73.7900, fallbackLabel: "North Maharashtra", isGps: false },
};

function bboxAround(lat: number, lon: number, deltaDeg = 0.25): { west: number; south: number; east: number; north: number; param: string } {
  const west = Math.max(-180, lon - deltaDeg);
  const east = Math.min(180, lon + deltaDeg);
  const south = Math.max(-90, lat - deltaDeg);
  const north = Math.min(90, lat + deltaDeg);
  return { west, south, east, north, param: `${west.toFixed(4)},${south.toFixed(4)},${east.toFixed(4)},${north.toFixed(4)}` };
}

export async function loadResidentData(location: ResidentLocation): Promise<ResidentFeed> {
  const bounds = bboxAround(location.lat, location.lon, 0.25);
  try {
    const [dashboard, alertData, map, mapConfig, live] = await Promise.all([
      apiData<ApiDashboard>(`/api/v1/dashboard?lat=${location.lat}&lon=${location.lon}&radius_m=25000`),
      apiData<ApiAlert[]>(`/api/v1/alerts?bbox=${bounds.param}&limit=100`).catch(() => []),
      apiData<{ features: MapFeature[] }>(`/api/v1/map/features?west=${bounds.west.toFixed(4)}&south=${bounds.south.toFixed(4)}&east=${bounds.east.toFixed(4)}&north=${bounds.north.toFixed(4)}`).catch(() => ({ features: [] })),
      apiData<MapConfig>("/api/v1/map/config").catch(() => null),
      apiData<LiveConditions>(`/api/v1/live-conditions?lat=${location.lat}&lon=${location.lon}`).catch(() => null),
    ]);
    const areaLabel = live?.location.label || location.fallbackLabel;
    const alertById = new Map(alertData.map((item) => [item.id, item]));
    const alerts = dashboard.alerts.map((nearby) => alertById.get(nearby.id) ?? {
      id: nearby.id,
      hazard_type: nearby.hazard_type ?? "other",
      headline: nearby.headline ?? "Source notice",
      instruction: nearby.instruction,
      status: nearby.status ?? "unknown",
      source_url: nearby.source_url ?? null,
      issued_at: nearby.issued_at,
      expires_at: nearby.expires_at,
    }).map((alert) => {
      const status = alert.status?.toLowerCase();
      return {
        id: alert.id,
        title: alert.headline,
        detail: alert.instruction || alert.description || "No additional instruction was provided by the source.",
        area: areaLabel,
        category: "source" as const,
        label: alert.hazard_type.replaceAll("_", " "),
        source: alert.issuer || "Source attribution unavailable",
        sourceUrl: alert.source_url || undefined,
        updatedAt: formatDate(alert.updated_at || alert.issued_at),
        issuedAt: formatDate(alert.issued_at),
        expiresAt: formatDate(alert.expires_at),
        guidance: alert.instruction || "Follow the original source instructions and check the expiry time.",
        trust: status === "test" || status === "exercise" ? "demo" as const : status === "active" || status === "updated" ? "official" as const : "unverified" as const,
      };
    });
    const resources = dashboard.resources.map((resource) => ({
      id: resource.id,
      name: resource.name,
      kind: resource.resource_type.includes("water") ? "water" as const : resource.resource_type.includes("cool") ? "cooling" as const : "shelter" as const,
      area: resource.address || "Address not provided",
      availability: resource.availability === "available" ? "Available" as const : resource.availability === "limited" ? "Limited" as const : resource.availability === "unavailable" ? "Unavailable" as const : "Needs recheck" as const,
      lastChecked: formatDate(resource.last_verified_at),
      trust: resource.last_verified_at ? "demo" as const : "stale" as const,
    }));
    const feed = {
      alerts,
      resources,
      observations: dashboard.observations,
      live,
      mapFeatures: map.features,
      mapConfig,
      mapCenter: { latitude: location.lat, longitude: location.lon },
    };
    const cachedAt = saveResidentFeed(location.key, feed);
    return { ...feed, apiConnected: true, cachedAt };
  } catch {
    return readResidentFeed(location.key) ?? {
      alerts: [],
      resources: [],
      apiConnected: false,
      observations: [],
      live: null,
      mapFeatures: [],
      mapConfig: null,
      mapCenter: { latitude: location.lat, longitude: location.lon },
    };
  }
}

export async function loadAlertPage(): Promise<DemoAlert[]> {
  const response = await apiData<ApiAlert[]>("/api/v1/alerts?limit=100");
  return response.map((alert) => ({
    id: alert.id,
    title: alert.headline,
    detail: alert.description || "No description provided.",
    area: "See affected area from source",
    category: "source",
    label: alert.hazard_type.replaceAll("_", " "),
    source: alert.issuer || "Source attribution unavailable",
    sourceUrl: alert.source_url || undefined,
    updatedAt: formatDate(alert.updated_at || alert.issued_at),
    issuedAt: formatDate(alert.issued_at),
    expiresAt: formatDate(alert.expires_at),
    guidance: alert.instruction || "Follow the original source instructions.",
    trust: alert.status?.toLowerCase() === "test" || alert.status?.toLowerCase() === "exercise" ? "demo" : alert.status?.toLowerCase() === "active" || alert.status?.toLowerCase() === "updated" ? "official" : "unverified",
  }));
}
