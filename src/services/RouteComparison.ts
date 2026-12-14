import type { RouteMapWaypoint } from './RouteGpxParser';
import type { RouteCoordinate } from './RoutePointFilter';
import type { WatchRoute, WatchWaypoint } from './RouteReader';
import { routeElevationSamples, slopeBands } from './TrackSlope';

export const COMPARISON_COLORS = ['#00808B', '#7043C8', '#BB3372', '#A75908', '#2C496C'] as const;
export const COMPARISON_LIMIT = COMPARISON_COLORS.length;

export type ComparisonRoute = {
  id: string;
  name: string;
  distanceM: number;
  ascentM: number;
} & ({ source: 'library'; libraryId: string; revision?: string; preview?: { lat: number; lon: number }[] } |
    { source: 'watch'; route: WatchRoute; waypoints: WatchWaypoint[] });

export type ComparisonMapGeometry = {
  points: [number, number][];
  waypoints: RouteMapWaypoint[];
  // A missing array is a lightweight preview. Null entries in a full route have no elevation.
  slopeBands: (number | null)[] | null;
};

export type ComparisonGeometry = {
  map: ComparisonMapGeometry;
  distanceM: number;
  ascentM: number | null;
};

export type ComparisonSelection = {
  route: ComparisonRoute;
  slot: number;
  preview: ComparisonMapGeometry | null;
  geometry: ComparisonGeometry | null;
};

export function isComparisonCoordinate({ lat, lon }: { lat: number; lon: number }): boolean {
  return Math.abs(lat) <= 90 && Math.abs(lon) <= 180;
}

function mapPoints(points: { lat: number; lon: number }[]): [number, number][] {
  return points.map(({ lat, lon }) => [lat, lon]);
}

function comparisonPreview(route: ComparisonRoute): ComparisonMapGeometry | null {
  const points = route.source === 'library'
    ? (route.preview ?? []).filter(isComparisonCoordinate)
    : route.route.points.map(({ latitude: lat, longitude: lon }) => ({ lat, lon })).filter(isComparisonCoordinate);
  if (points.length < 2) return null;
  const count = Math.min(120, points.length);
  const preview = Array.from({ length: count }, (_, index) => points[Math.round(index * (points.length - 1) / (count - 1))]);
  return { points: mapPoints(preview), waypoints: [], slopeBands: null };
}

export function comparisonMapGeometry(points: RouteCoordinate[], waypoints: RouteMapWaypoint[]): ComparisonMapGeometry {
  return { points: mapPoints(points), waypoints, slopeBands: slopeBands(routeElevationSamples(points)).bands.slice(1) };
}

export function toggleComparisonRoute(current: ComparisonSelection[], route: ComparisonRoute): ComparisonSelection[] {
  if (current.some(entry => entry.route.id === route.id)) {
    return current.filter(entry => entry.route.id !== route.id);
  }
  if (current.length >= COMPARISON_LIMIT) return current;
  const slot = COMPARISON_COLORS.findIndex((_, index) => !current.some(entry => entry.slot === index));
  return [...current, { route, slot, preview: comparisonPreview(route), geometry: null }];
}
