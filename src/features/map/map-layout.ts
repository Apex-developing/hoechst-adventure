import { nodes } from '../../content/adventure/nodes';
import { routes, transitAnchors } from '../../content/adventure/routes';
import { geographyBounds, type GeoPoint } from './map-geography';

export type CoordinateConfidence = 'mapped' | 'approximate' | 'fictional';

export interface MapAnchor {
  id: string;
  label: string;
  latitude: number;
  longitude: number;
  confidence: CoordinateConfidence;
  sourceUrl?: string;
  isTransit: boolean;
}

export interface MapDisplayPlacement {
  offsetX: number;
  offsetY: number;
  labelX?: number;
  labelY?: number;
  labelAnchorX?: number;
}

export interface MapMarkerCluster {
  id: string;
  nodeIds: readonly string[];
  latitude: number;
  longitude: number;
  radius: number;
}

/*
 * Geographic anchor points laid over the local OSM base. Mapped points use
 * published map references; sublocations and crossings remain approximate.
 */
const positions: Record<string, Omit<MapAnchor, 'id' | 'label' | 'isTransit'>> = {
  'home-base': { latitude: 50.1036, longitude: 8.5348, confidence: 'approximate' },
  'tennis-club': { latitude: 50.10245, longitude: 8.53175, confidence: 'mapped', sourceUrl: 'https://hoechsterthc.de/club/' },
  'police-station': { latitude: 50.10539, longitude: 8.54294, confidence: 'mapped', sourceUrl: 'https://mapcarta.com/W104416569' },
  leibnizschule: { latitude: 50.10532, longitude: 8.54177, confidence: 'mapped', sourceUrl: 'https://www.leibnizschule-ffm.de/kontakt/' },
  'helene-lange-schule': { latitude: 50.10717, longitude: 8.55447, confidence: 'mapped', sourceUrl: 'https://hela-frankfurt.de/kontakt/' },
  'hoechst-bahnhof': { latitude: 50.1022, longitude: 8.54265, confidence: 'mapped', sourceUrl: 'https://mapcarta.com/18196730' },
  'station-technical-room': { latitude: 50.10228, longitude: 8.5429, confidence: 'approximate' },
  'altstadt-gateway': { latitude: 50.09955, longitude: 8.54570, confidence: 'approximate' },
  'caretaker-house': { latitude: 50.09898, longitude: 8.54840, confidence: 'approximate' },
  justinuskirche: { latitude: 50.0989188, longitude: 8.5490351, confidence: 'mapped', sourceUrl: 'https://frankfurt.de/themen/kultur/baukultur/kulturdenkmale-und-denkxweb/st-justinuskirche' },
  crypts: { latitude: 50.0989188, longitude: 8.5490351, confidence: 'approximate' },
  'schloss-upper': { latitude: 50.0982899, longitude: 8.5472032, confidence: 'mapped', sourceUrl: 'https://mapcarta.com/de/W95427496' },
  'schloss-dungeons': { latitude: 50.0982899, longitude: 8.5472032, confidence: 'approximate' },
  stadtpark: { latitude: 50.10893, longitude: 8.55579, confidence: 'mapped', sourceUrl: 'https://www.openstreetmap.org/?mlat=50.10893&mlon=8.55579#map=19/50.10893/8.55579' },
  'friedhof-hoechst': { latitude: 50.11485, longitude: 8.54866, confidence: 'mapped', sourceUrl: 'https://www.openstreetmap.org/?mlat=50.11485&mlon=8.54866#map=19/50.11485/8.54866' },
  'industrial-edge': { latitude: 50.0970085, longitude: 8.5292515, confidence: 'mapped', sourceUrl: 'https://www.openstreetmap.org/?mlat=50.0970085&mlon=8.5292515#map=18/50.0970085/8.5292515' },
  'industrial-core': { latitude: 50.09615, longitude: 8.53300, confidence: 'fictional' },
  'heimchen-rail-crossing': { latitude: 50.10037, longitude: 8.53173, confidence: 'mapped', sourceUrl: 'https://www.openstreetmap.org/?mlat=50.10037&mlon=8.53173#map=19/50.10037/8.53173' },
  'stadtpark-rail-underpass': { latitude: 50.10315, longitude: 8.5469, confidence: 'mapped', sourceUrl: 'https://www.openstreetmap.org/?mlat=50.10315&mlon=8.5469#map=19/50.10315/8.5469' },
  'schloss-riverside-door': { latitude: 50.09800, longitude: 8.54680, confidence: 'approximate' },
};

export const mapAnchors: readonly MapAnchor[] = [
  ...nodes.map((node) => ({
    id: node.id,
    label: node.mapLabel,
    ...positions[node.id],
    isTransit: false,
  })),
  ...transitAnchors.map((anchor) => ({
    id: anchor.id,
    label: anchor.label,
    ...positions[anchor.id],
    isTransit: true,
  })),
];

/* Nearby scenes share their real mapped location; selection happens in a cluster. */
export const mapMarkerClusters: readonly MapMarkerCluster[] = [
  { id: 'justinuskirche-cluster', nodeIds: ['justinuskirche', 'crypts', 'caretaker-house'], latitude: 50.0989188, longitude: 8.5490351, radius: 18 },
  { id: 'schloss-cluster', nodeIds: ['schloss-upper', 'schloss-dungeons'], latitude: 50.0982899, longitude: 8.5472032, radius: 18 },
];

export function mapClusterAnchorIds(cluster: MapMarkerCluster) {
  const anchors = new Set<string>(cluster.nodeIds);
  for (const route of routes) {
    if (route.access !== 'hidden') continue;
    if (cluster.nodeIds.includes(route.from)) anchors.add(route.to);
    if (cluster.nodeIds.includes(route.to)) anchors.add(route.from);
  }
  return [...anchors];
}

export const mapCanvasSize = { width: 1000, height: 720 };

export interface MapScreenPoint {
  x: number;
  y: number;
}

export function offsetPolyline(points: readonly MapScreenPoint[], offset: number): MapScreenPoint[] {
  return points.map((point, index) => {
    const previous = points[Math.max(0, index - 1)];
    const next = points[Math.min(points.length - 1, index + 1)];
    const dx = next.x - previous.x;
    const dy = next.y - previous.y;
    const length = Math.hypot(dx, dy) || 1;
    return { x: point.x - dy / length * offset, y: point.y + dx / length * offset };
  });
}

export function railwaySleepers(points: readonly MapScreenPoint[], spacing = 18, halfLength = 12) {
  const sleepers: Array<readonly [number, number, number, number]> = [];
  let distanceSinceSleeper = spacing;
  for (let index = 0; index < points.length - 1; index += 1) {
    const start = points[index];
    const end = points[index + 1];
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const segmentLength = Math.hypot(dx, dy);
    if (segmentLength < 1) continue;
    const normalX = -dy / segmentLength;
    const normalY = dx / segmentLength;
    for (let distance = distanceSinceSleeper; distance <= segmentLength; distance += spacing) {
      const ratio = distance / segmentLength;
      const x = start.x + dx * ratio;
      const y = start.y + dy * ratio;
      sleepers.push([x - normalX * halfLength, y - normalY * halfLength, x + normalX * halfLength, y + normalY * halfLength]);
    }
    distanceSinceSleeper = (distanceSinceSleeper - segmentLength) % spacing;
    if (distanceSinceSleeper <= 0) distanceSinceSleeper += spacing;
  }
  return sleepers;
}

export function getMapPointForCoordinates([latitude, longitude]: GeoPoint) {
  const longitudeScale = Math.cos(50.1075 * Math.PI / 180);
  const minX = geographyBounds.minLongitude * longitudeScale;
  const maxX = geographyBounds.maxLongitude * longitudeScale;
  const mapWidth = maxX - minX;
  const mapHeight = geographyBounds.maxLatitude - geographyBounds.minLatitude;
  const margin = 30;
  const scale = Math.min(
    (mapCanvasSize.width - margin * 2) / mapWidth,
    (mapCanvasSize.height - margin * 2) / mapHeight,
  );
  const drawingWidth = mapWidth * scale;
  const drawingHeight = mapHeight * scale;
  const offsetX = (mapCanvasSize.width - drawingWidth) / 2;
  const offsetY = (mapCanvasSize.height - drawingHeight) / 2;
  return {
    x: offsetX + (longitude * longitudeScale - minX) * scale,
    y: offsetY + (geographyBounds.maxLatitude - latitude) * scale,
  };
}

export function getMapPoint(anchorId: string) {
  const anchor = mapAnchors.find((candidate) => candidate.id === anchorId);
  if (!anchor) return null;
  return getMapPointForCoordinates([anchor.latitude, anchor.longitude]);
}

export const mapCoordinateNotes = {
  approximateCount: mapAnchors.filter((anchor) => anchor.confidence === 'approximate').length,
  mappedCount: mapAnchors.filter((anchor) => anchor.confidence === 'mapped').length,
  fictionalCount: mapAnchors.filter((anchor) => anchor.confidence === 'fictional').length,
};
