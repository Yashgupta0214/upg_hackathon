import type { DemoAlert, DemoResource, AreaKey } from "@/lib/demo-data";
import { apiData, formatDate } from "@/lib/api-client";

type ApiAlert = { id: string; hazard_type: string; headline: string; description?: string | null; instruction?: string | null; issuer?: string | null; source_url?: string | null; status: string; issued_at?: string | null; expires_at?: string | null; updated_at?: string | null };
type ApiResource = {
  id: string;
  name: string;
  resource_type: string;
  address?: string | null;
  availability: string;
  availability_note?: string | null;
  last_verified_at?: string | null;
  updated_at?: string | null;
  distance_m?: number | null;
  geometry?: { type: string; coordinates: unknown } | null;
};
export type SafetyObservation = { metric: string; value_numeric?: number | null; value_text?: string | null; unit?: string | null; observed_at?: string | null; station?: string | null; source_url?: string | null; is_test?: boolean };
export type MapFeature = { id?: string; geometry?: { type: string; coordinates: unknown }; properties?: { headline?: string; hazard_type?: string; severity?: string } };
export type MapConfig = { tile_url: string; attribution: string; attribution_url: string };
type ApiVerifiedReport = {
  id: string;
  category: string;
  description: string;
  submitted_at?: string | null;
  observed_at?: string | null;
  headline?: string | null;
  verification_state?: string | null;
  verified_at?: string | null;
  latitude?: number | string | null;
  longitude?: number | string | null;
};
type ApiBroadcast = {
  id: string;
  title: string;
  body: string;
  created_at?: string | null;
  expires_at?: string | null;
  source_summary?: Array<{ title?: string; source_url?: string | null }> | null;
};
export type ApiDashboard = {
  alerts: Array<{ id: string; hazard_type?: string; headline?: string; instruction?: string | null; severity?: string; status?: string; source_url?: string | null; issued_at?: string | null; expires_at?: string | null }>;
  resources: ApiResource[];
  observations: SafetyObservation[];
  verified_reports?: ApiVerifiedReport[];
  broadcasts?: ApiBroadcast[];
};

function detectOfficialAgency(...texts: Array<string | null | undefined>): "police" | "fire" | null {
  for (const value of texts) {
    if (!value) continue;
    const trimmed = value.trimStart().toUpperCase();
    if (trimmed.startsWith("[POLICE]")) return "police";
    if (trimmed.startsWith("[FIRE DEPT]")) return "fire";
  }
  return null;
}

function validHttpUrl(value: unknown): string | undefined {
  if (typeof value !== "string" || !value.trim()) return undefined;
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:" ? url.toString() : undefined;
  } catch {
    return undefined;
  }
}

export type LiveNearbyResource = {
  id: string;
  name: string;
  resource_type: "hospital" | "police" | "fire_station" | "water_point";
  address: string;
  latitude: number;
  longitude: number;
  distance_km?: number;
  source: string;
};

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
  nearby_resources?: LiveNearbyResource[];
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

const MAX_RESOURCE_RADIUS_KM = 3;

function distanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function dbResourceDistanceKm(resource: ApiResource, originLat: number, originLon: number): number | undefined {
  if (resource.distance_m != null) {
    const meters = Number(resource.distance_m);
    if (Number.isFinite(meters) && meters >= 0) return meters / 1000;
  }
  const coords = resource.geometry?.type === "Point" && Array.isArray(resource.geometry.coordinates)
    ? resource.geometry.coordinates
    : null;
  if (coords && coords.length >= 2) {
    const lon = Number(coords[0]);
    const lat = Number(coords[1]);
    if (Number.isFinite(lat) && Number.isFinite(lon)) return distanceKm(originLat, originLon, lat, lon);
  }
  return undefined;
}

function osmResourceDistanceKm(item: LiveNearbyResource, originLat: number, originLon: number): number | undefined {
  if (Number.isFinite(item.latitude) && Number.isFinite(item.longitude)) {
    return distanceKm(originLat, originLon, item.latitude, item.longitude);
  }
  if (typeof item.distance_km === "number" && Number.isFinite(item.distance_km) && item.distance_km >= 0) {
    return item.distance_km;
  }
  return undefined;
}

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
      apiData<ApiDashboard>(`/api/v1/dashboard?lat=${location.lat}&lon=${location.lon}&radius_m=25000&resource_radius_m=3000`),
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
    const broadcastAlerts: DemoAlert[] = (dashboard.broadcasts ?? []).map((notice) => {
      const sourceUrl = Array.isArray(notice.source_summary) ? validHttpUrl(notice.source_summary[0]?.source_url) : undefined;
      const agency = detectOfficialAgency(notice.title, notice.body);
      return {
        id: notice.id,
        title: notice.title,
        detail: notice.body,
        area: areaLabel,
        category: "source" as const,
        label: agency === "police" ? "police" : agency === "fire" ? "fire dept" : "emergency alert",
        source: agency === "police" ? "Official Police Report" : agency === "fire" ? "Official Fire Dept Report" : "Surakshit SOS admin broadcast",
        sourceUrl,
        updatedAt: formatDate(notice.created_at),
        issuedAt: formatDate(notice.created_at),
        expiresAt: formatDate(notice.expires_at),
        guidance: notice.body,
        trust: "official" as const,
      };
    });
    const verifiedReportAlerts: DemoAlert[] = (dashboard.verified_reports ?? []).map((report) => {
      const lat = Number(report.latitude);
      const lon = Number(report.longitude);
      const hasCoords = report.latitude !== null && report.latitude !== undefined && report.longitude !== null && report.longitude !== undefined && Number.isFinite(lat) && Number.isFinite(lon);
      const agency = detectOfficialAgency(report.headline, report.description);
      return {
        id: report.id,
        title: report.headline || report.category,
        detail: report.description,
        area: hasCoords ? `${lat.toFixed(3)}, ${lon.toFixed(3)}` : areaLabel,
        category: "community" as const,
        label: agency === "police" ? "police" : agency === "fire" ? "fire dept" : report.category.replaceAll("_", " "),
        source: agency === "police" ? "Official Police Report" : agency === "fire" ? "Official Fire Dept Report" : "Admin-verified community report",
        sourceUrl: `/reports/${report.id}`,
        updatedAt: formatDate(report.verified_at || report.submitted_at),
        issuedAt: formatDate(report.submitted_at || report.observed_at || report.verified_at),
        expiresAt: agency ? "Active · official report" : "Active · admin verified",
        guidance: agency === "police"
          ? "Official Police report. Open the linked report for details and follow on-site instructions."
          : agency === "fire"
            ? "Official Fire Dept report. Open the linked report for details and follow on-site instructions."
            : "Admin-verified community report. Open the linked report for details and follow official instructions.",
        trust: agency ? "official" as const : "verified" as const,
      };
    });
    const seenAlertIds = new Set<string>();
    const combinedAlerts = [...broadcastAlerts, ...verifiedReportAlerts, ...alerts].filter((item) => {
      if (seenAlertIds.has(item.id)) return false;
      seenAlertIds.add(item.id);
      return true;
    });
    const verifiedReportFeatures: MapFeature[] = (dashboard.verified_reports ?? [])
      .filter((report) => report.latitude !== null && report.latitude !== undefined && report.longitude !== null && report.longitude !== undefined && Number.isFinite(Number(report.latitude)) && Number.isFinite(Number(report.longitude)))
      .map((report) => ({
        id: report.id,
        geometry: { type: "Point", coordinates: [Number(report.longitude), Number(report.latitude)] },
        properties: {
          headline: report.headline || report.category.replaceAll("_", " "),
          hazard_type: report.category,
          severity: "moderate",
        },
      }));
    const dbResources: DemoResource[] = dashboard.resources.flatMap((resource) => {
      const dist = dbResourceDistanceKm(resource, location.lat, location.lon);
      if (dist !== undefined && dist > MAX_RESOURCE_RADIUS_KM) return [];
      return [{
        id: resource.id,
        name: resource.name,
        kind: resource.resource_type.includes("water") ? "water" as const : resource.resource_type.includes("cool") ? "cooling" as const : "shelter" as const,
        area: resource.address || "Address not provided",
        availability: resource.availability === "available" ? "Available" as const : resource.availability === "limited" ? "Limited" as const : resource.availability === "unavailable" ? "Unavailable" as const : "Needs recheck" as const,
        lastChecked: formatDate(resource.last_verified_at),
        trust: resource.last_verified_at ? "verified" as const : "stale" as const,
        distanceKm: dist !== undefined ? Number(dist.toFixed(1)) : undefined,
      }];
    });
    const seenResourceNames = new Set(dbResources.map((item) => item.name.toLowerCase()));
    const nearbyOsm = (live?.nearby_resources ?? []).flatMap((item) => {
      const dist = osmResourceDistanceKm(item, location.lat, location.lon);
      if (dist !== undefined && dist > MAX_RESOURCE_RADIUS_KM) return [];
      return [{ item, dist }];
    });
    const osmResources: DemoResource[] = nearbyOsm
      .filter(({ item }) => !seenResourceNames.has(item.name.toLowerCase()))
      .map(({ item, dist }) => ({
        id: item.id,
        name: item.name,
        kind: item.resource_type === "water_point" ? "water" as const : "shelter" as const,
        area: `${item.resource_type.replaceAll("_", " ")} · ${item.address}`,
        availability: "Needs recheck" as const,
        lastChecked: "OpenStreetMap",
        trust: "unverified" as const,
        distanceKm: dist !== undefined ? Number(dist.toFixed(1)) : undefined,
      }));
    const resources = [...dbResources, ...osmResources].sort((a, b) => {
      if (a.distanceKm == null && b.distanceKm == null) return 0;
      if (a.distanceKm == null) return 1;
      if (b.distanceKm == null) return -1;
      return a.distanceKm - b.distanceKm;
    });
    const osmFeatures: MapFeature[] = nearbyOsm
      .filter(({ item, dist }) => dist !== undefined && dist <= MAX_RESOURCE_RADIUS_KM && Number.isFinite(item.latitude) && Number.isFinite(item.longitude))
      .map(({ item }) => ({
        id: item.id,
        geometry: { type: "Point", coordinates: [item.longitude, item.latitude] },
        properties: { headline: `${item.name} (${item.resource_type.replaceAll("_", " ")})`, hazard_type: item.resource_type },
      }));
    const feed = {
      alerts: combinedAlerts,
      resources,
      observations: dashboard.observations,
      live,
      mapFeatures: [...map.features, ...verifiedReportFeatures, ...osmFeatures],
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
