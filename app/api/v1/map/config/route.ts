import { z } from "zod";
import { errorResponse } from "../../../../../lib/errors";

const https = z.url({ protocol: /^https$/ });
const tileConfig = z.object({
  tile_url: https.refine((url) => ["{z}", "{x}", "{y}"].every((part) => url.includes(part))),
  attribution: z.string().trim().min(1),
  attribution_url: https,
});
const osm = {
  tile_url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
  attribution: "© OpenStreetMap contributors",
  attribution_url: "https://www.openstreetmap.org/copyright",
};

export function GET() {
  const { MAP_TILE_URL, MAP_TILE_ATTRIBUTION, MAP_TILE_ATTRIBUTION_URL } = process.env;
  const configured = MAP_TILE_URL || MAP_TILE_ATTRIBUTION || MAP_TILE_ATTRIBUTION_URL;
  const parsed = tileConfig.safeParse(configured ? {
    tile_url: MAP_TILE_URL,
    attribution: MAP_TILE_ATTRIBUTION,
    attribution_url: MAP_TILE_ATTRIBUTION_URL,
  } : osm);
  if (!parsed.success) return errorResponse(503, "MAP_CONFIGURATION_UNAVAILABLE", "Map tile configuration is unavailable.");
  return Response.json({ data: parsed.data }, { headers: { "Cache-Control": "no-store" } });
}
