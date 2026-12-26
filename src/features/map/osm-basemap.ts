import { useEffect, useState } from 'react';
import { getMapPointForCoordinates } from './map-layout';

export type OsmPosition = readonly [longitude: number, latitude: number];
export type OsmLine = readonly OsmPosition[];
export type OsmRing = readonly OsmPosition[];

export type OsmGeometry =
  | { type: 'Point'; coordinates: OsmPosition }
  | { type: 'LineString'; coordinates: OsmLine }
  | { type: 'MultiLineString'; coordinates: readonly OsmLine[] }
  | { type: 'Polygon'; coordinates: readonly OsmRing[] }
  | { type: 'MultiPolygon'; coordinates: readonly (readonly OsmRing[])[] };

export type OsmFeatureKind = 'building' | 'cemetery' | 'green' | 'historic' | 'industrial' | 'place' | 'rail' | 'road' | 'school' | 'station' | 'stream' | 'water';

export interface OsmFeature {
  type: 'Feature';
  geometry: OsmGeometry;
  properties: Readonly<Record<string, string | number>>;
  kind: OsmFeatureKind;
}

export interface OsmBasemap {
  type: 'FeatureCollection';
  name: string;
  source: string;
  license: string;
  bbox: readonly [west: number, south: number, east: number, north: number];
  features: readonly OsmFeature[];
}

let cachedBasemap: OsmBasemap | null = null;
let basemapRequest: Promise<OsmBasemap> | null = null;

export function loadOsmBasemap() {
  if (cachedBasemap) return Promise.resolve(cachedBasemap);
  if (!basemapRequest) {
    basemapRequest = fetch(`${import.meta.env.BASE_URL}data/hoechst-osm.geojson`)
      .then((response) => {
        if (!response.ok) throw new Error(`OSM-підкладка недоступна (${response.status}).`);
        return response.json() as Promise<OsmBasemap>;
      })
      .then((data) => {
        cachedBasemap = data;
        return data;
      })
      .catch((error: unknown) => {
        basemapRequest = null;
        throw error;
      });
  }
  return basemapRequest;
}

export function useOsmBasemap() {
  const [basemap, setBasemap] = useState<OsmBasemap | null>(cachedBasemap);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void loadOsmBasemap().then((data) => {
      if (active) setBasemap(data);
    }).catch((reason: unknown) => {
      if (active) setError(reason instanceof Error ? reason.message : 'Не вдалося завантажити локальні дані OSM.');
    });
    return () => { active = false; };
  }, []);

  return { basemap, error };
}

export function osmFeatureLines(feature: OsmFeature): readonly OsmLine[] {
  switch (feature.geometry.type) {
    case 'LineString': return [feature.geometry.coordinates];
    case 'MultiLineString': return feature.geometry.coordinates;
    default: return [];
  }
}

export function osmFeatureRings(feature: OsmFeature): readonly OsmRing[] {
  switch (feature.geometry.type) {
    case 'Polygon': return feature.geometry.coordinates.slice(0, 1);
    case 'MultiPolygon': return feature.geometry.coordinates.map((polygon) => polygon[0]).filter((ring): ring is OsmRing => Boolean(ring));
    default: return [];
  }
}

export function osmFeaturePoint(feature: OsmFeature) {
  return feature.geometry.type === 'Point' ? feature.geometry.coordinates : null;
}

export function osmPositionToScreen([longitude, latitude]: OsmPosition) {
  return getMapPointForCoordinates([latitude, longitude]);
}

export function osmPathData(positions: readonly OsmPosition[], close = false) {
  if (!positions.length) return '';
  const points = positions.map(osmPositionToScreen);
  const path = points.map((point, index) => `${index ? 'L' : 'M'}${point.x.toFixed(2)} ${point.y.toFixed(2)}`).join(' ');
  return close ? `${path} Z` : path;
}

export function osmRoadClass(feature: OsmFeature): 'major' | 'street' | 'local' | 'path' {
  const highway = feature.properties.highway;
  if (['motorway', 'motorway_link', 'trunk', 'trunk_link', 'primary', 'primary_link'].includes(String(highway))) return 'major';
  if (['secondary', 'secondary_link', 'tertiary', 'tertiary_link'].includes(String(highway))) return 'street';
  if (['footway', 'path', 'cycleway', 'bridleway', 'steps', 'pedestrian'].includes(String(highway))) return 'path';
  return 'local';
}

export function osmRoadWidth(feature: OsmFeature) {
  const highway = feature.properties.highway;
  if (['motorway', 'motorway_link', 'trunk', 'trunk_link', 'primary', 'primary_link'].includes(String(highway))) return 4.2;
  if (['secondary', 'secondary_link'].includes(String(highway))) return 3.2;
  if (['tertiary', 'tertiary_link'].includes(String(highway))) return 2.6;
  if (highway === 'service') return 1.2;
  if (highway === 'track') return 1.4;
  if (['footway', 'path', 'cycleway', 'bridleway'].includes(String(highway))) return 0.85;
  if (highway === 'steps') return 0.7;
  return 1.8;
}

export interface OsmRoadLabel {
  name: string;
  x: number;
  y: number;
  angle: number;
  rank: number;
}

export function osmRoadLabels(features: readonly OsmFeature[], limit = 14): OsmRoadLabel[] {
  const labels = new Map<string, OsmRoadLabel>();
  for (const feature of features) {
    const name = feature.properties.name;
    const roadClass = osmRoadClass(feature);
    if (feature.kind !== 'road' || typeof name !== 'string' || (roadClass !== 'major' && roadClass !== 'street')) continue;
    for (const line of osmFeatureLines(feature)) {
      const points = line.map(osmPositionToScreen);
      if (points.length < 2) continue;
      let totalLength = 0;
      for (let index = 1; index < points.length; index += 1) totalLength += Math.hypot(points[index].x - points[index - 1].x, points[index].y - points[index - 1].y);
      const existing = labels.get(name);
      if (existing && existing.rank >= totalLength) continue;
      const targetDistance = totalLength / 2;
      let distance = 0;
      let center = points[Math.floor(points.length / 2)];
      for (let index = 1; index < points.length; index += 1) {
        const start = points[index - 1];
        const end = points[index];
        const segmentLength = Math.hypot(end.x - start.x, end.y - start.y);
        if (distance + segmentLength >= targetDistance) {
          const ratio = segmentLength ? (targetDistance - distance) / segmentLength : 0;
          center = { x: start.x + (end.x - start.x) * ratio, y: start.y + (end.y - start.y) * ratio };
          break;
        }
        distance += segmentLength;
      }
      let angle = Math.atan2(points.at(-1)!.y - points[0].y, points.at(-1)!.x - points[0].x) * 180 / Math.PI;
      if (angle > 90 || angle < -90) angle += 180;
      labels.set(name, { name, x: center.x, y: center.y, angle, rank: totalLength });
    }
  }
  return [...labels.values()].sort((first, second) => second.rank - first.rank).slice(0, limit);
}

export function featurePath(feature: OsmFeature) {
  if (feature.geometry.type === 'Point') {
    const point = osmPositionToScreen(feature.geometry.coordinates);
    return { type: 'point' as const, x: point.x, y: point.y };
  }
  if (feature.geometry.type === 'Polygon' || feature.geometry.type === 'MultiPolygon') {
    return { type: 'area' as const, d: osmFeatureRings(feature).map((ring) => osmPathData(ring, true)).join(' ') };
  }
  return { type: 'line' as const, d: osmFeatureLines(feature).map((line) => osmPathData(line)).join(' ') };
}
