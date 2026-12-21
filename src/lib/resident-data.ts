import type { DemoAlert, DemoResource, AreaKey } from "@/lib/demo-data";
import { apiData, formatDate } from "@/lib/api-client";

type ApiAlert = { id: string; hazard_type: string; headline: string; description?: string | null; instruction?: string | null; issuer?: string | null; source_url?: string | null; status: string; issued_at?: string | null; expires_at?: string | null; updated_at?: string | null };
type ApiResource = { id: string; name: string; resource_type: string; address?: string | null; availability: string; availability_note?: string | null; last_verified_at?: string | null; updated_at?: string | null };
export type SafetyObservation = { metric: string; value_numeric?: number | null; value_text?: string | null; unit?: string | null; observed_at?: string | null; station?: string | null; source_url?: string | null; is_test?: boolean };
export type MapFeature = { id?: string; geometry?: { type: string; coordinates: unknown }; properties?: { headline?: string; hazard_type?: string; severity?: string } };
export type MapConfig = { tile_url: string; attribution: string; attribution_url: string };
export type ApiDashboard = { alerts: Array<{ id: string; hazard_type?: string; headline?: string; instruction?: string | null; severity?: string; issued_at?: string | null; expires_at?: string | null }>; resources: ApiResource[]; observations: SafetyObservation[] };
const areas: Record<AreaKey, { lat: number; lon: number; bbox: string }> = {
  delhi: { lat: 28.5245, lon: 77.2066, bbox: "76.85,28.4,77.35,28.75" },
  "north-maharashtra": { lat: 20.0063, lon: 73.7900, bbox: "73.55,19.8,74.1,20.2" },
};

export async function loadResidentData(areaKey: AreaKey): Promise<{ alerts: DemoAlert[]; resources: DemoResource[]; apiConnected: boolean; observations: SafetyObservation[]; mapFeatures: MapFeature[]; mapConfig: MapConfig | null; mapCenter: { latitude: number; longitude: number } }> {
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
      status: "active",
      issued_at: nearby.issued_at,
      expires_at: nearby.expires_at,
    }).map((alert) => ({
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
      trust: alert.status === "test" || alert.status === "exercise" ? "demo" as const : "official" as const,
    }));
    const resources = dashboard.resources.map((resource) => ({
      id: resource.id,
      name: resource.name,
      kind: resource.resource_type.includes("water") ? "water" as const : resource.resource_type.includes("cool") ? "cooling" as const : "shelter" as const,
      area: resource.address || "Address not provided",
      availability: resource.availability === "available" ? "Available" as const : resource.availability === "limited" ? "Limited" as const : resource.availability === "unavailable" ? "Unavailable" as const : "Needs recheck" as const,
      lastChecked: formatDate(resource.last_verified_at),
      trust: resource.last_verified_at ? "demo" as const : "stale" as const,
    }));
    return { alerts, resources, apiConnected: true, observations: dashboard.observations, mapFeatures: map.features, mapConfig, mapCenter: { latitude: center.lat, longitude: center.lon } };
  } catch {
    return { alerts: [], resources: [], apiConnected: false, observations: [], mapFeatures: [], mapConfig: null, mapCenter: { latitude: center.lat, longitude: center.lon } };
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
    trust: alert.status === "test" || alert.status === "exercise" ? "demo" : "official",
  }));
}
