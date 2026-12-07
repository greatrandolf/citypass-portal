/**
 * Small, pure geometry helpers for the Street Sweepers maps (degrees in, meters out). The polygon
 * rules mirror `citypass-backend/functions/src/sweepers/geo.ts` (kept as a copy: no cross-folder imports).
 */
import type { LatLng } from '@/services/sweepers';

export type Bounds = { south: number; west: number; north: number; east: number };

const EARTH_RADIUS_M = 6_371_000;
const toRad = (deg: number) => (deg * Math.PI) / 180;

/** Every vertex of a district or route must be inside this box (feature plan D10). */
export const CEBU_BOUNDS: Bounds = { south: 10.2, north: 10.55, west: 123.7, east: 124.05 };

/** Whether `point` lies inside `bounds` (edges included). */
export function inBounds([lat, lng]: LatLng, b: Bounds): boolean {
  return lat >= b.south && lat <= b.north && lng >= b.west && lng <= b.east;
}

/** The smallest bounds containing every point. Throws for an empty list. */
export function boundsOf(points: readonly LatLng[]): Bounds {
  if (points.length === 0) throw new Error('boundsOf needs at least one point');
  let south = Infinity;
  let west = Infinity;
  let north = -Infinity;
  let east = -Infinity;
  for (const [lat, lng] of points) {
    south = Math.min(south, lat);
    north = Math.max(north, lat);
    west = Math.min(west, lng);
    east = Math.max(east, lng);
  }
  return { south, west, north, east };
}

/** Even-odd ray casting. Fine for the small, simple polygons used here. */
export function pointInPolygon([lat, lng]: LatLng, polygon: readonly LatLng[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [yi, xi] = polygon[i];
    const [yj, xj] = polygon[j];
    const crosses = yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi;
    if (crosses) inside = !inside;
  }
  return inside;
}

/**
 * Shortest distance in meters from `point` to the polyline `path`. Uses an equirectangular
 * projection around the point, which is accurate to well under a meter at city scale.
 */
export function distanceToPathMeters(point: LatLng, path: readonly LatLng[]): number {
  if (path.length === 0) return Infinity;
  const cosLat = Math.cos(toRad(point[0]));
  const project = ([lat, lng]: LatLng): [number, number] => [
    toRad(lng - point[1]) * cosLat * EARTH_RADIUS_M,
    toRad(lat - point[0]) * EARTH_RADIUS_M,
  ];
  const pts = path.map(project);
  if (pts.length === 1) return Math.hypot(pts[0][0], pts[0][1]);
  let best = Infinity;
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1];
    const [bx, by] = pts[i];
    const dx = bx - ax;
    const dy = by - ay;
    const len2 = dx * dx + dy * dy;
    // The point is the projection origin (0, 0).
    const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len2));
    best = Math.min(best, Math.hypot(ax + t * dx, ay + t * dy));
  }
  return best;
}

/** Distance in meters between two points (equirectangular; city scale). */
export function distanceMeters(a: LatLng, b: LatLng): number {
  return distanceToPathMeters(a, [b]);
}

/** The point halfway along the path by length (where the selected route's number label sits). */
export function pathMidpoint(path: readonly LatLng[]): LatLng {
  if (path.length === 0) throw new Error('pathMidpoint needs at least one point');
  if (path.length === 1) return path[0];
  const lengths = path.slice(1).map((p, i) => distanceMeters(path[i], p));
  const half = lengths.reduce((a, b) => a + b, 0) / 2;
  let walked = 0;
  for (let i = 0; i < lengths.length; i++) {
    if (walked + lengths[i] >= half) {
      const t = lengths[i] === 0 ? 0 : (half - walked) / lengths[i];
      const [aLat, aLng] = path[i];
      const [bLat, bLng] = path[i + 1];
      return [aLat + (bLat - aLat) * t, aLng + (bLng - aLng) * t];
    }
    walked += lengths[i];
  }
  return path[path.length - 1];
}

/** Web Mercator y for a latitude, in "world" units (0..1 over the whole map). */
function mercatorY(lat: number): number {
  const s = Math.sin(toRad(lat));
  return 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI);
}

/**
 * The integer zoom at which `bounds` fits a `width` x `height` px map with `padding` px on each
 * side (256 px tiles, Web Mercator), capped at `maxZoom`. Same rule as Leaflet's `fitBounds`.
 */
export function fitZoom(b: Bounds, width: number, height: number, padding: number, maxZoom: number): number {
  const w = Math.max(1, width - 2 * padding);
  const h = Math.max(1, height - 2 * padding);
  const dx = Math.max((b.east - b.west) / 360, 1e-9);
  const dy = Math.max(Math.abs(mercatorY(b.south) - mercatorY(b.north)), 1e-9);
  const zoom = Math.floor(Math.min(Math.log2(w / (256 * dx)), Math.log2(h / (256 * dy))));
  return Math.min(zoom, maxZoom);
}

/** Local equirectangular projection (metres) around `origin`. */
function projector(origin: LatLng): (p: LatLng) => [number, number] {
  const cosLat = Math.cos(toRad(origin[0]));
  return ([lat, lng]) => [toRad(lng - origin[1]) * cosLat * EARTH_RADIUS_M, toRad(lat - origin[0]) * EARTH_RADIUS_M];
}

/** Area in square metres (shoelace over the local projection). 0 for fewer than 3 points. */
export function polygonAreaM2(polygon: readonly LatLng[]): number {
  if (polygon.length < 3) return 0;
  const pts = polygon.map(projector(polygon[0]));
  let twice = 0;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) twice += pts[j][0] * pts[i][1] - pts[i][0] * pts[j][1];
  return Math.abs(twice) / 2;
}

type XY = readonly [number, number];

function orientation(a: XY, b: XY, c: XY): number {
  const v = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  return v > 1e-18 ? 1 : v < -1e-18 ? -1 : 0;
}

function onSegment(a: XY, b: XY, p: XY): boolean {
  return Math.min(a[0], b[0]) <= p[0] && p[0] <= Math.max(a[0], b[0]) && Math.min(a[1], b[1]) <= p[1] && p[1] <= Math.max(a[1], b[1]);
}

function segmentsIntersect(a: XY, b: XY, c: XY, d: XY): boolean {
  const o1 = orientation(a, b, c);
  const o2 = orientation(a, b, d);
  const o3 = orientation(c, d, a);
  const o4 = orientation(c, d, b);
  if (o1 !== o2 && o3 !== o4) return true;
  return (
    (o1 === 0 && onSegment(a, b, c)) || (o2 === 0 && onSegment(a, b, d)) || (o3 === 0 && onSegment(c, d, a)) || (o4 === 0 && onSegment(c, d, b))
  );
}

/**
 * True when the closed ring has at least 3 distinct vertices and no edge touches or crosses a
 * non-adjacent edge (adjacent edges may only share their vertex). Same rule as the server.
 */
export function isSimplePolygon(polygon: readonly LatLng[]): boolean {
  const n = polygon.length;
  if (n < 3) return false;
  const pts: XY[] = polygon.map(([lat, lng]) => [lng, lat]);
  if (new Set(pts.map(([x, y]) => `${x},${y}`)).size !== n) return false;
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    for (let j = i + 1; j < n; j++) {
      const c = pts[j];
      const d = pts[(j + 1) % n];
      if (j === i + 1 || (i === 0 && j === n - 1)) {
        const [shared, p, q] = j === i + 1 ? [b, a, d] : [a, b, c];
        if (orientation(p, shared, q) === 0 && (onSegment(p, shared, q) || onSegment(shared, q, p))) return false;
        continue;
      }
      if (segmentsIntersect(a, b, c, d)) return false;
    }
  }
  return true;
}

/** Area-weighted centroid (the vertex mean for a degenerate ring). Throws for an empty list. */
export function polygonCentroid(polygon: readonly LatLng[]): LatLng {
  const n = polygon.length;
  if (n === 0) throw new Error('polygonCentroid needs at least one point');
  const [oLat, oLng] = polygon[0];
  const rel = polygon.map(([lat, lng]) => [lng - oLng, lat - oLat] as const);
  let a = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const cross = rel[j][0] * rel[i][1] - rel[i][0] * rel[j][1];
    a += cross;
    cx += (rel[j][0] + rel[i][0]) * cross;
    cy += (rel[j][1] + rel[i][1]) * cross;
  }
  if (Math.abs(a) < 1e-18) {
    return [polygon.reduce((s, p) => s + p[0], 0) / n, polygon.reduce((s, p) => s + p[1], 0) / n];
  }
  return [oLat + cy / (3 * a), oLng + cx / (3 * a)];
}

/** Where a polygon's label goes: its centroid when that is inside, else the first vertex. */
export function polygonLabelPoint(polygon: readonly LatLng[]): LatLng {
  const c = polygonCentroid(polygon);
  return pointInPolygon(c, polygon) ? c : polygon[0];
}
