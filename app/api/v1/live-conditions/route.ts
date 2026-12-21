import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { errorResponse } from "../../../../lib/errors";

const querySchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lon: z.coerce.number().min(-180).max(180),
});

export const runtime = "nodejs";

type NearbyResource = {
  id: string;
  name: string;
  resource_type: "hospital" | "police" | "fire_station" | "water_point";
  address: string;
  latitude: number;
  longitude: number;
  distance_km: number;
  source: "OpenStreetMap";
};

const MAX_RESOURCE_RADIUS_KM = 3;
const CACHE_TTL_MS = 10 * 60 * 1_000;
const LIVE_CONDITIONS_CACHE_TTL_MS = 2 * 60 * 1_000;
const MAX_LIVE_CONDITIONS_CACHE_ENTRIES = 100;
const USER_AGENT = "SurakshitSOS/1.0 (+https://upghackathon-production.up.railway.app)";
const cacheStore = globalThis as typeof globalThis & {
  safeSOSNearbyCache?: Map<string, { expiresAt: number; resources: NearbyResource[] }>;
  safeSOSLiveConditionsCache?: Map<string, { expiresAt: number; data: unknown }>;
};

function distanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function weatherLabel(code: number | null | undefined): string {
  if (code == null) return "Current reading";
  if (code === 0) return "Clear sky";
  if (code <= 3) return "Partly cloudy";
  if (code === 45 || code === 48) return "Fog";
  if (code >= 51 && code <= 57) return "Drizzle";
  if (code >= 61 && code <= 67) return "Rain";
  if (code >= 71 && code <= 77) return "Snow";
  if (code >= 80 && code <= 82) return "Rain showers";
  if (code >= 85 && code <= 86) return "Snow showers";
  if (code >= 95) return "Thunderstorm";
  return "Current reading";
}

function aqiBand(aqi: number | null | undefined): string {
  if (aqi == null) return "unavailable";
  if (aqi <= 50) return "Good";
  if (aqi <= 100) return "Moderate";
  if (aqi <= 150) return "Unhealthy for sensitive groups";
  if (aqi <= 200) return "Unhealthy";
  if (aqi <= 300) return "Very unhealthy";
  return "Hazardous";
}

async function fetchJson<T>(url: string, headers?: Record<string, string>, timeoutMs = 6000, retries = 1): Promise<T | null> {
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const response = await fetch(url, {
        headers: { Accept: "application/json", ...headers },
        cache: "no-store",
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!response.ok) {
        if (attempt < retries) continue;
        return null;
      }
      return (await response.json()) as T;
    } catch {
      if (attempt < retries) continue;
      return null;
    }
  }
  return null;
}

type NominatimItem = {
  place_id?: number;
  name?: string;
  display_name?: string;
  lat?: string;
  lon?: string;
};

async function fetchNearbyResources(lat: number, lon: number): Promise<NearbyResource[]> {
  const cacheKey = `${lat.toFixed(3)},${lon.toFixed(3)}`;
  const cache = (cacheStore.safeSOSNearbyCache ??= new Map());
  const cached = cache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return cached.resources;

  const boxRadiusKm = 3.5;
  const latDelta = boxRadiusKm / 111.32;
  const cosLat = Math.max(0.2, Math.cos((lat * Math.PI) / 180));
  const lonDelta = boxRadiusKm / (111.32 * cosLat);
  const west = Math.max(-180, lon - lonDelta);
  const east = Math.min(180, lon + lonDelta);
  const south = Math.max(-90, lat - latDelta);
  const north = Math.min(90, lat + latDelta);
  const viewbox = `${west.toFixed(4)},${north.toFixed(4)},${east.toFixed(4)},${south.toFixed(4)}`;
  const headers = { "User-Agent": USER_AGENT };
  const queries: Array<{ term: string; type: NearbyResource["resource_type"] }> = [
    { term: "hospital", type: "hospital" },
    { term: "police", type: "police" },
    { term: "fire station", type: "fire_station" },
  ];

  const results = await Promise.all(
    queries.map(async ({ term, type }) => {
      const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&q=${encodeURIComponent(term)}&viewbox=${viewbox}&bounded=1&limit=10`;
      const rows = (await fetchJson<NominatimItem[]>(url, headers, 4000, 0)) ?? [];
      return rows
        .map((item): NearbyResource | null => {
          const name = item.name?.trim();
          const itemLat = Number(item.lat);
          const itemLon = Number(item.lon);
          if (!name || !Number.isFinite(itemLat) || !Number.isFinite(itemLon)) return null;
          const dist = distanceKm(lat, lon, itemLat, itemLon);
          if (dist > MAX_RESOURCE_RADIUS_KM) return null;
          const shortAddress = (item.display_name ?? "")
            .split(",")
            .slice(1, 4)
            .map((part) => part.trim())
            .filter(Boolean)
            .join(", ");
          return {
            id: `osm-${type}-${item.place_id ?? `${itemLat}-${itemLon}`}`,
            name,
            resource_type: type,
            address: shortAddress || "Address on OpenStreetMap",
            latitude: itemLat,
            longitude: itemLon,
            distance_km: Number(dist.toFixed(1)),
            source: "OpenStreetMap",
          };
        })
        .filter((item): item is NearbyResource => item !== null);
    }),
  );

  const dedup = new Map<string, NearbyResource>();
  for (const item of results.flat()) {
    const key = item.name.toLowerCase();
    const existing = dedup.get(key);
    if (!existing || item.distance_km < existing.distance_km) {
      dedup.set(key, item);
    }
  }
  const resources = Array.from(dedup.values())
    .sort((a, b) => a.distance_km - b.distance_km || a.name.localeCompare(b.name))
    .slice(0, 12);
  if (resources.length > 0) {
    cache.set(cacheKey, { expiresAt: Date.now() + CACHE_TTL_MS, resources });
  }
  return resources;
}

export async function GET(request: NextRequest) {
  const parsed = querySchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));
  if (!parsed.success) return errorResponse(400, "INVALID_QUERY", "Provide valid lat and lon.");
  const { lat, lon } = parsed.data;
  const cacheKey = `${lat.toFixed(3)},${lon.toFixed(3)}`;
  const liveCache = (cacheStore.safeSOSLiveConditionsCache ??= new Map());
  const cached = liveCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return NextResponse.json({ data: cached.data }, { headers: { "Cache-Control": "no-store" } });
  }
  if (cached) liveCache.delete(cacheKey);

  const latStr = lat.toFixed(4);
  const lonStr = lon.toFixed(4);

  const weatherUrl = `https://api.open-meteo.com/v1/forecast?latitude=${latStr}&longitude=${lonStr}&current=temperature_2m,relative_humidity_2m,apparent_temperature,wind_speed_10m,weather_code&timezone=auto`;
  const aqiUrl = `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${latStr}&longitude=${lonStr}&current=us_aqi,pm2_5,pm10&hourly=us_aqi&past_hours=6&forecast_hours=0&timezone=auto`;
  const geoUrl = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${latStr}&lon=${lonStr}&zoom=12`;

  type WeatherResp = {
    current?: {
      time?: string;
      temperature_2m?: number;
      relative_humidity_2m?: number;
      apparent_temperature?: number;
      wind_speed_10m?: number;
      weather_code?: number;
    };
  };
  type AqiResp = {
    current?: {
      time?: string;
      us_aqi?: number;
      pm2_5?: number;
      pm10?: number;
    };
    hourly?: {
      time?: string[];
      us_aqi?: Array<number | null>;
    };
  };
  type GeoResp = {
    name?: string;
    display_name?: string;
    address?: {
      suburb?: string;
      neighbourhood?: string;
      city_district?: string;
      city?: string;
      town?: string;
      village?: string;
      county?: string;
      state_district?: string;
      state?: string;
    };
  };

  const [weather, aqi, geo, nearbyResources] = await Promise.all([
    fetchJson<WeatherResp>(weatherUrl),
    fetchJson<AqiResp>(aqiUrl),
    fetchJson<GeoResp>(geoUrl, { "User-Agent": USER_AGENT }, 4000, 0),
    fetchNearbyResources(lat, lon),
  ]);

  const hourlyTimes = aqi?.hourly?.time ?? [];
  const hourlyValues = aqi?.hourly?.us_aqi ?? [];
  const aqiTrend = hourlyTimes
    .map((time, index) => {
      const value = hourlyValues[index];
      if (typeof value !== "number" || !Number.isFinite(value)) return null;
      const label = time.includes("T") ? time.split("T")[1].slice(0, 5) : time;
      return { time, label, value: Math.round(value) };
    })
    .filter((point): point is { time: string; label: string; value: number } => point !== null);

  const addr = geo?.address;
  const locality =
    addr?.suburb ||
    addr?.neighbourhood ||
    addr?.city_district ||
    addr?.city ||
    addr?.town ||
    addr?.village ||
    addr?.county ||
    addr?.state_district ||
    geo?.name ||
    null;
  const region = addr?.state || addr?.county || null;
  const locationLabel = locality && region && locality !== region ? `${locality}, ${region}` : locality || region || null;

  const currentAqi = typeof aqi?.current?.us_aqi === "number" ? Math.round(aqi.current.us_aqi) : null;
  const temp = typeof weather?.current?.temperature_2m === "number" ? Math.round(weather.current.temperature_2m) : null;

  const data = {
    location: {
      latitude: lat,
      longitude: lon,
      label: locationLabel,
      locality,
      region,
      source: geo ? "OpenStreetMap Nominatim" : null,
    },
    weather: weather?.current
      ? {
          temperature_c: temp,
          feels_like_c: typeof weather.current.apparent_temperature === "number" ? Math.round(weather.current.apparent_temperature) : null,
          humidity_pct: typeof weather.current.relative_humidity_2m === "number" ? Math.round(weather.current.relative_humidity_2m) : null,
          wind_kmh: typeof weather.current.wind_speed_10m === "number" ? Math.round(weather.current.wind_speed_10m) : null,
          condition: weatherLabel(weather.current.weather_code),
          observed_at: weather.current.time ?? null,
          source: "Open-Meteo Weather",
          source_url: "https://open-meteo.com/",
        }
      : null,
    air_quality: aqi?.current
      ? {
          us_aqi: currentAqi,
          band: aqiBand(currentAqi),
          pm2_5: typeof aqi.current.pm2_5 === "number" ? Number(aqi.current.pm2_5.toFixed(1)) : null,
          pm10: typeof aqi.current.pm10 === "number" ? Number(aqi.current.pm10.toFixed(1)) : null,
          observed_at: aqi.current.time ?? null,
          source: "Open-Meteo Air Quality",
          source_url: "https://open-meteo.com/en/docs/air-quality-api",
          trend: aqiTrend,
        }
      : null,
    nearby_resources: nearbyResources,
    fetched_at: new Date().toISOString(),
  };

  if (weather || aqi || geo || nearbyResources.length > 0) {
    liveCache.delete(cacheKey);
    while (liveCache.size >= MAX_LIVE_CONDITIONS_CACHE_ENTRIES) {
      const oldestKey = liveCache.keys().next().value;
      if (oldestKey === undefined) break;
      liveCache.delete(oldestKey);
    }
    // Only cache for the full 2 minutes when both weather and AQI succeeded;
    // otherwise use a brief 10s TTL so the next poll heals transient Open-Meteo misses immediately.
    const ttlMs = weather && aqi?.current ? LIVE_CONDITIONS_CACHE_TTL_MS : 10_000;
    liveCache.set(cacheKey, { expiresAt: Date.now() + ttlMs, data });
  }

  return NextResponse.json({ data }, { headers: { "Cache-Control": "no-store" } });
}
