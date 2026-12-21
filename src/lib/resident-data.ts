import type { DemoAlert, DemoResource, AreaKey } from "@/lib/demo-data";
import { apiData, formatDate } from "@/lib/api-client";

type ApiAlert = { id: string; hazard_type: string; headline: string; description?: string | null; instruction?: string | null; issuer?: string | null; source_url?: string | null; status: string; issued_at?: string | null; expires_at?: string | null; updated_at?: string | null };
type ApiResource = { id: string; name: string; resource_type: string; address?: string | null; availability: string; availability_note?: string | null; last_verified_at?: string | null; updated_at?: string | null };
export type SafetyObservation = { metric: string; value_numeric?: number | null; value_text?: string | null; unit?: string | null; observed_at?: string | null; station?: string | null; source_url?: string | null; is_test?: boolean };
export type MapFeature = { id?: string; geometry?: { type: string; coordinates: unknown }; properties?: { headline?: string; hazard_type?: string; severity?: string } };
export type MapConfig = { tile_url: string; attribution: string; attribution_url: string };
export type ApiDashboard = { alerts: Array<{ id: string; hazard_type?: string; headline?: string; instruction?: string | null; severity?: string; status?: string; source_url?: string | null; issued_at?: string | null; expires_at?: string | null }>; resources: ApiResource[]; observations: SafetyObservation[] };
export type ResidentFeed = { alerts: DemoAlert[]; resources: DemoResource[]; apiConnected: boolean; observations: SafetyObservation[]; mapFeatures: MapFeature[]; mapConfig: MapConfig | null; mapCenter: { latitude: number; longitude: number }; cachedAt?: string };

type SavedResidentFeed = Omit<ResidentFeed, "apiConnected" | "cachedAt"> & { version: 1; cachedAt: string };
const RESIDENT_CACHE_MAX_AGE_MS = 24 * 60 * 60 * 1_000;
const cacheKey = (area: AreaKey) => `safesos-resident-snapshot-v1:${area}`;

function saveResidentFeed(area: AreaKey, feed: Omit<ResidentFeed, "apiConnected" | "cachedAt">): string | undefined {
  const cachedAt = new Date().toISOString();
  try {
    const saved: SavedResidentFeed = { ...feed, version: 1, cachedAt };
    window.localStorage.setItem(cacheKey(area), JSON.stringify(saved));
    return cachedAt;
  } catch {
    // Fresh API data remains usable if storage is unavailable or full.
    return undefined;
  }
}

function readResidentFeed(area: AreaKey): ResidentFeed | null {
  try {
    const raw = window.localStorage.getItem(cacheKey(area));
    if (!raw) return null;
    const saved: unknown = JSON.parse(raw);
    if (!saved || typeof saved !== "object") return null;
    const candidate = saved as Partial<SavedResidentFeed>;
    const cachedAt = typeof candidate.cachedAt === "string" ? Date.parse(candidate.cachedAt) : NaN;
    if (candidate.version !== 1 || !Number.isFinite(cachedAt) || Date.now() - cachedAt > RESIDENT_CACHE_MAX_AGE_MS || cachedAt > Date.now() + 60_000) return null;
    if (!Array.isArray(candidate.alerts) || !Array.isArray(candidate.resources) || !Array.isArray(candidate.observations) || !Array.isArray(candidate.mapFeatures)) return null;
    return { ...candidate, apiConnected: false, cachedAt: new Date(cachedAt).toISOString() } as ResidentFeed;
  } catch {
    return null;
  }
}

const areas: Record<AreaKey, { lat: number; lon: number; bbox: string }> = {
  delhi: { lat: 28.5245, lon: 77.2066, bbox: "76.85,28.4,77.35,28.75" },
  "north-maharashtra": { lat: 20.0063, lon: 73.7900, bbox: "73.55,19.8,74.1,20.2" },
};

export async function loadResidentData(areaKey: AreaKey): Promise<ResidentFeed> {
  const center = areas[areaKey];
  try {
    const dashboard = await apiData<ApiDashboard>(`/api/v1/dashboard?lat=${center.lat}&lon=${center.lon}&radius_m=12000`);
    const alertData = await apiData<ApiAlert[]>(`/api/v1/alerts?bbox=${center.bbox}&limit=100`).catch(() => []);
    const [map, mapConfig] = await Promise.all([
      apiData<{ features: MapFeature[] }>(`/api/v1/map/features?west=${center.bbox.split(",")[0]}&south=${center.bbox.split(",")[1]}&east=${center.bbox.split(",")[2]}&north=${center.bbox.split(",")[3]}`).catch(() => ({ features: [] })),
      apiData<MapConfig>("/api/v1/map/config").catch(() => null),
    ]);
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
        area: areaKey === "delhi" ? "South Delhi" : "North Maharashtra",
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
    const feed = { alerts, resources, observations: dashboard.observations, mapFeatures: map.features, mapConfig, mapCenter: { latitude: center.lat, longitude: center.lon } };
    const cachedAt = saveResidentFeed(areaKey, feed);
    return { ...feed, apiConnected: true, cachedAt };
  } catch {
    return readResidentFeed(areaKey) ?? { alerts: [], resources: [], apiConnected: false, observations: [], mapFeatures: [], mapConfig: null, mapCenter: { latitude: center.lat, longitude: center.lon } };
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
