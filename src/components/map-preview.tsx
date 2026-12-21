"use client";

import { useEffect, useState } from "react";
import { ExternalLink, Minus, Plus } from "lucide-react";
import type { MapConfig, MapFeature } from "@/lib/resident-data";

type Props = {
  center: { latitude: number; longitude: number };
  config: MapConfig | null;
  features: MapFeature[];
  label?: string;
  isGps?: boolean;
};

const DEFAULT_OSM_CONFIG: MapConfig = {
  tile_url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
  attribution: "© OpenStreetMap contributors",
  attribution_url: "https://www.openstreetmap.org/copyright",
};

const TILE_SIZE = 256;
const MIN_ZOOM = 10;
const MAX_ZOOM = 16;

export function MapPreview({ center, config, features, label, isGps }: Props) {
  const [zoom, setZoom] = useState(13);
  const [failedTiles, setFailedTiles] = useState<Set<string>>(() => new Set());
  const effectiveConfig = config ?? DEFAULT_OSM_CONFIG;
  const tileTemplate = effectiveConfig.tile_url;

  useEffect(() => {
    setFailedTiles(new Set());
  }, [center.latitude, center.longitude, tileTemplate, zoom]);

  const scale = 2 ** zoom;
  const centerWorldX = ((center.longitude + 180) / 360) * scale;
  const centerLatRad = (Math.max(-85.0511, Math.min(85.0511, center.latitude)) * Math.PI) / 180;
  const centerWorldY = ((1 - Math.asinh(Math.tan(centerLatRad)) / Math.PI) / 2) * scale;

  const centerTileX = Math.floor(centerWorldX);
  const centerTileY = Math.floor(centerWorldY);
  const fracX = (centerWorldX - centerTileX) * TILE_SIZE;
  const fracY = (centerWorldY - centerTileY) * TILE_SIZE;

  // Render a 5x3 tile grid centered exactly on the user's pixel coordinate.
  const tileOffsetsX = [-2, -1, 0, 1, 2];
  const tileOffsetsY = [-1, 0, 1];
  const wrapX = (x: number) => ((x % scale) + scale) % scale;

  const markers = features.flatMap((feature) => {
    const point = featurePoint(feature);
    if (!point) return [];
    const projected = project(point[0], point[1], zoom);
    const dxPx = (projected.x - centerWorldX) * TILE_SIZE;
    const dyPx = (projected.y - centerWorldY) * TILE_SIZE;
    // Only render markers within a reasonable distance around the viewport.
    if (Math.abs(dxPx) > 600 || Math.abs(dyPx) > 360) return [];
    return [
      {
        dxPx,
        dyPx,
        hazard: feature.properties?.hazard_type ?? "",
        label: feature.properties?.headline ?? feature.properties?.hazard_type ?? "Safety feature",
      },
    ];
  });

  const osmLink = `https://www.openstreetmap.org/?mlat=${center.latitude.toFixed(5)}&mlon=${center.longitude.toFixed(5)}#map=${zoom}/${center.latitude.toFixed(5)}/${center.longitude.toFixed(5)}`;
  const locationText = label || `${center.latitude.toFixed(4)}, ${center.longitude.toFixed(4)}`;

  return (
    <figure className="overflow-hidden rounded-xl border border-border bg-card">
      <div
        className="relative h-[240px] w-full overflow-hidden bg-secondary sm:h-[340px]"
        role="img"
        aria-label={`Live map centered on ${locationText}`}
      >
        <div
          className="pointer-events-none absolute left-1/2 top-1/2"
          style={{ width: 0, height: 0 }}
        >
          {tileOffsetsY.map((dy) =>
            tileOffsetsX.map((dx) => {
              const tx = wrapX(centerTileX + dx);
              const ty = centerTileY + dy;
              if (ty < 0 || ty >= scale) return null;
              const key = `${zoom}-${tx}-${ty}`;
              if (failedTiles.has(key)) return null;
              const src = tileTemplate
                .replaceAll("{z}", String(zoom))
                .replaceAll("{x}", String(tx))
                .replaceAll("{y}", String(ty));
              return (
                <img
                  key={key}
                  src={src}
                  alt=""
                  width={TILE_SIZE}
                  height={TILE_SIZE}
                  draggable={false}
                  className="absolute max-w-none select-none"
                  style={{
                    left: `${dx * TILE_SIZE - fracX}px`,
                    top: `${dy * TILE_SIZE - fracY}px`,
                    width: `${TILE_SIZE}px`,
                    height: `${TILE_SIZE}px`,
                  }}
                  onError={() => {
                    setFailedTiles((prev) => {
                      const next = new Set(prev);
                      next.add(key);
                      return next;
                    });
                  }}
                />
              );
            }),
          )}

          {markers.map((marker, index) => (
            <span
              key={`${marker.label}-${index}`}
              title={marker.label}
              className="pointer-events-auto absolute size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-primary shadow-[0_2px_8px_rgba(15,23,42,0.45)]"
              style={{ left: `${marker.dxPx}px`, top: `${marker.dyPx}px` }}
            />
          ))}
        </div>

        {/* Exact live location marker pinned at the center */}
        <div
          className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2"
          title={isGps ? `Your live location: ${locationText}` : locationText}
        >
          <span className="absolute -inset-3 animate-ping rounded-full bg-blue-500/35" />
          <span className="relative block size-4 rounded-full border-[3px] border-white bg-blue-600 shadow-[0_2px_10px_rgba(37,99,235,0.55)]" />
        </div>

        {/* Floating location badge */}
        <div className="absolute left-3 top-3 max-w-[calc(100%-4.5rem)] truncate rounded-lg border border-border/80 bg-card/95 px-2.5 py-1.5 text-xs font-medium text-foreground shadow-sm backdrop-blur sm:max-w-[75%] sm:whitespace-normal">
          <span className={`mr-1.5 inline-block size-2 rounded-full ${isGps ? "bg-blue-600" : "bg-primary"}`} />
          {isGps ? "Live GPS" : "Area"} · {locationText}
        </div>

        {/* Zoom controls */}
        <div className="absolute right-3 top-3 flex flex-col overflow-hidden rounded-lg border border-border/80 bg-card/95 shadow-sm backdrop-blur">
          <button
            type="button"
            aria-label="Zoom in"
            disabled={zoom >= MAX_ZOOM}
            onClick={() => setZoom((z) => Math.min(MAX_ZOOM, z + 1))}
            className="flex size-10 items-center justify-center border-b border-border text-foreground transition-colors hover:bg-muted disabled:opacity-40 sm:size-9"
          >
            <Plus aria-hidden="true" className="size-4" />
          </button>
          <button
            type="button"
            aria-label="Zoom out"
            disabled={zoom <= MIN_ZOOM}
            onClick={() => setZoom((z) => Math.max(MIN_ZOOM, z - 1))}
            className="flex size-10 items-center justify-center text-foreground transition-colors hover:bg-muted disabled:opacity-40 sm:size-9"
          >
            <Minus aria-hidden="true" className="size-4" />
          </button>
        </div>
      </div>

      <figcaption className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs text-muted-foreground">
        <span>
          {center.latitude.toFixed(4)}, {center.longitude.toFixed(4)} · zoom {zoom} · {markers.length} nearby Surakshit SOS markers
        </span>
        <div className="flex flex-wrap items-center gap-3">
          <a href={osmLink} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-medium text-primary underline underline-offset-4">
            Open full map
            <ExternalLink aria-hidden="true" className="size-3" />
          </a>
          <a href={effectiveConfig.attribution_url} target="_blank" rel="noreferrer" className="underline underline-offset-4">
            {effectiveConfig.attribution}
          </a>
        </div>
      </figcaption>
    </figure>
  );
}

function project(longitude: number, latitude: number, zoom: number) {
  const scale = 2 ** zoom;
  const latitudeRadians = (Math.max(-85.0511, Math.min(85.0511, latitude)) * Math.PI) / 180;
  return {
    x: ((longitude + 180) / 360) * scale,
    y: ((1 - Math.asinh(Math.tan(latitudeRadians)) / Math.PI) / 2) * scale,
  };
}

function featurePoint(feature: MapFeature): [number, number] | null {
  const geometry = feature.geometry;
  if (!geometry || !Array.isArray(geometry.coordinates)) return null;
  if (geometry.type === "Point") return numericPair(geometry.coordinates);

  const ring = geometry.type === "Polygon"
    ? geometry.coordinates[0]
    : geometry.type === "MultiPolygon"
      ? geometry.coordinates[0]?.[0]
      : null;
  if (!Array.isArray(ring)) return null;
  const points = ring.map(numericPair).filter((point): point is [number, number] => point !== null);
  if (points.length === 0) return null;
  return [
    points.reduce((total, point) => total + point[0], 0) / points.length,
    points.reduce((total, point) => total + point[1], 0) / points.length,
  ];
}

function numericPair(value: unknown): [number, number] | null {
  if (!Array.isArray(value) || typeof value[0] !== "number" || typeof value[1] !== "number") return null;
  return [value[0], value[1]];
}
