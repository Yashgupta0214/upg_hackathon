import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { errorResponse } from "../../../../lib/errors";

const querySchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lon: z.coerce.number().min(-180).max(180),
});

export const runtime = "nodejs";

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

async function fetchJson<T>(url: string, headers?: Record<string, string>, timeoutMs = 7000): Promise<T | null> {
  try {
    const response = await fetch(url, {
      headers: { Accept: "application/json", ...headers },
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) return null;
    return (await response.json()) as T;
  } catch {
    return null;
  }
}

export async function GET(request: NextRequest) {
  const parsed = querySchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));
  if (!parsed.success) return errorResponse(400, "INVALID_QUERY", "Provide valid lat and lon.");
  const { lat, lon } = parsed.data;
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

  const [weather, aqi, geo] = await Promise.all([
    fetchJson<WeatherResp>(weatherUrl),
    fetchJson<AqiResp>(aqiUrl),
    fetchJson<GeoResp>(geoUrl, { "User-Agent": "SafeSOS/1.0 (+https://upghackathon-production.up.railway.app)" }),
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

  return NextResponse.json(
    {
      data: {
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
        fetched_at: new Date().toISOString(),
      },
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
