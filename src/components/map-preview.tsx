"use client";

import { useState } from "react";
import Image from "next/image";
import type { MapConfig, MapFeature } from "@/lib/resident-data";
import { TrustBadge } from "@/components/safe-ui";

type Props = {
  center: { latitude: number; longitude: number };
  config: MapConfig | null;
  features: MapFeature[];
};

const zoom = 11;
const columns = 4;
const rows = 2;

export function MapPreview({ center, config, features }: Props) {
  const [tileFailed, setTileFailed] = useState(false);
  const centerPoint = project(center.longitude, center.latitude);
  const startX = Math.floor(centerPoint.x) - Math.floor(columns / 2);
  const startY = Math.floor(centerPoint.y) - Math.floor(rows / 2);
  const markers = features.flatMap((feature) => {
    const point = featurePoint(feature);
    if (!point) return [];
    const projected = project(point[0], point[1]);
    const x = ((projected.x - startX) / columns) * 100;
    const y = ((projected.y - startY) / rows) * 100;
    if (x < 0 || x > 100 || y < 0 || y > 100) return [];
    return [{ x, y, label: feature.properties?.headline ?? feature.properties?.hazard_type ?? "Safety feature" }];
  });
  const tileTemplate = config?.tile_url ?? "";
  const useTiles = Boolean(tileTemplate && !tileFailed);

  return (
    <figure className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="relative aspect-[16/8] overflow-hidden bg-secondary">
        {useTiles ? (
          <div className="absolute inset-0 grid grid-cols-4 grid-rows-2" aria-label="OpenStreetMap base map with SafeSOS feature markers" role="img">
            {Array.from({ length: columns * rows }, (_, index) => {
              const x = startX + index % columns;
              const y = startY + Math.floor(index / columns);
              const src = tileTemplate.replaceAll("{z}", String(zoom)).replaceAll("{x}", String(x)).replaceAll("{y}", String(y));
              return <img key={`${x}-${y}`} src={src} alt="" loading="lazy" draggable={false} className="size-full min-w-0 object-cover" onError={() => setTileFailed(true)} />;
            })}
            {markers.map((marker, index) => (
              <span
                key={`${marker.label}-${index}`}
                title={marker.label}
                className="absolute size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-primary shadow-[0_2px_8px_rgba(15,23,42,0.35)]"
                style={{ left: `${marker.x}%`, top: `${marker.y}%` }}
              />
            ))}
          </div>
        ) : (
          <>
            <Image
              src="/safesos-neighborhood.png"
              alt="Illustrative neighborhood scene with a marked route, park, and water point; not a live map."
              fill
              sizes="(max-width: 1280px) 100vw, 40vw"
              className="object-cover"
            />
            <div className="absolute left-3 top-3"><TrustBadge status="demo" label="Illustration · not live" /></div>
          </>
        )}
      </div>
      <figcaption className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs text-muted-foreground">
        <span>{useTiles ? `${markers.length} API feature markers · base map tiles load from the configured provider` : "Illustrative neighborhood artwork · not a live basemap"}</span>
        {useTiles && config ? <a href={config.attribution_url} target="_blank" rel="noreferrer" className="underline underline-offset-4">{config.attribution}</a> : <span>Map data unavailable</span>}
      </figcaption>
    </figure>
  );
}

function project(longitude: number, latitude: number) {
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
