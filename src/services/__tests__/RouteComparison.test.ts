import { COMPARISON_LIMIT, comparisonMapGeometry, toggleComparisonRoute, type ComparisonRoute } from '../RouteComparison';

const library = (id: string, name = id): ComparisonRoute => ({
  id: `library:${id}`, libraryId: id, source: 'library', name, distanceM: 1000, ascentM: 0,
});
const watch: ComparisonRoute = {
  id: 'watch:ridge', source: 'watch', name: 'Ridge', distanceM: 1000, ascentM: 0,
  route: { name: 'Ridge', points: [], distanceM: 1000, ascentM: 0, descentM: 0 }, waypoints: [],
};

test('Library and watch routes share five slots, including routes still loading', () => {
  const routes = [library('ridge', 'Ridge'), watch, library('a'), library('b'), library('c')];
  const selected = routes.reduce(toggleComparisonRoute, []);
  expect(selected).toHaveLength(COMPARISON_LIMIT);
  expect(new Set(selected.map(entry => entry.slot)).size).toBe(COMPARISON_LIMIT);
  expect(selected.every(entry => entry.geometry === null)).toBe(true);
  expect(toggleComparisonRoute(selected, library('sixth'))).toBe(selected);
});

test('Deselecting a route frees its color without changing another route’s color', () => {
  const ridge = library('ridge', 'Ridge');
  const selected = [ridge, watch].reduce(toggleComparisonRoute, []);
  const removed = toggleComparisonRoute(selected, ridge);
  expect(removed).toEqual([selected[1]]);
  const added = toggleComparisonRoute(removed, library('replacement'));
  expect(added[0]).toBe(selected[1]);
  expect(added[1].slot).toBe(selected[0].slot);
});

test('A saved route can display its preview while full geometry and slope bands load', () => {
  const route: ComparisonRoute = {
    id: 'library:preview', libraryId: 'preview', source: 'library', name: 'Ridge', distanceM: 400, ascentM: 60,
    preview: [{ lat: 23.5, lon: 121 }, { lat: 120, lon: 122 }, { lat: 23.503, lon: 121 }],
  };
  const [selection] = toggleComparisonRoute([], route);
  expect(selection.geometry).toBeNull();
  expect(selection.preview).toEqual({ points: [[23.5, 121], [23.503, 121]], slopeBands: null, waypoints: [] });
  expect(comparisonMapGeometry([
    { lat: 23.5, lon: 121, alt: 200 }, { lat: 23.501, lon: 121, alt: 220 }, { lat: 23.503, lon: 121, alt: 260 },
  ], [{ lat: 23.501, lon: 121, name: 'Viewpoint' }])).toEqual({
    points: [[23.5, 121], [23.501, 121], [23.503, 121]], slopeBands: [4, 4],
    waypoints: [{ lat: 23.501, lon: 121, name: 'Viewpoint' }],
  });
});

test('The already-read watch route has a bounded preview on its first selection', () => {
  const points = Array.from({ length: 240 }, (_, index) => ({ latitude: 23, longitude: 120 + index * 0.001, altitude: index }));
  const [entry] = toggleComparisonRoute([], { ...watch, route: { ...watch.route, points } });
  expect(entry.preview?.points).toHaveLength(120);
  expect(entry.preview?.points[0]).toEqual([23, points[0].longitude]);
  expect(entry.preview?.points[119]).toEqual([23, points[239].longitude]);
  expect(entry.preview?.slopeBands).toBeNull();
});
