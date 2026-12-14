import { TRACK_COLOR } from './MapTile';

export const ROUTE_PATH_SCRIPT = `
function drawRoutePath(layer, points, colors, casing, casingWidth, coreWidth) {
  drawRouteStroke(layer, points, casing, casingWidth);
  drawRouteSegments(layer, points, colors, coreWidth);
}

function drawRouteStroke(layer, points, color, weight) {
  return L.polyline(points, { color, weight, interactive: false, smoothFactor: 0 }).addTo(layer);
}

function drawRouteSegments(layer, points, colors, width) {
  const segments = new Map();
  let line, previousColor;
  for (let i = 1; i < points.length; i++) {
    const color = colors?.[i - 1] ?? '${TRACK_COLOR}';
    if (color !== previousColor) {
      if (!segments.has(color)) segments.set(color, []);
      line = [points[i - 1]];
      segments.get(color).push(line);
      previousColor = color;
    }
    line.push(points[i]);
  }
  for (const [color, lines] of segments) {
    drawRouteStroke(layer, lines, color, width);
  }
}
`;

export const ROUTE_COMPARISON_MAP_STYLES = `
.route-comparison-number {
  box-sizing: border-box; display: grid; place-items: center;
  width: 22px; height: 22px; border: 2px solid currentColor; border-radius: 50%;
  background: #fff; box-shadow: 0 1px 4px #10243780; font: 700 12px/1 -apple-system, system-ui, sans-serif;
}
`;

export const ROUTE_COMPARISON_MAP_SCRIPT = `
const comparisonLayers = L.layerGroup().addTo(map);
const comparedRoutes = new Map();
const coreWidth = 2.4;
const outlineWidth = 3.7; // 0.65 px per side, half the previous 1.3 px.
let comparisonOrder = [], focusedRouteId = null, lastAutoFit;
let nextRouteMask = 0, routeMaskObserver;
map.setView([20, 0], 2);

function setRouteMaskViewport(entry, svg) {
  const { x, y, width, height } = svg.viewBox.baseVal;
  for (const element of [entry.mask, entry.maskBackground]) {
    element.setAttribute('x', x);
    element.setAttribute('y', y);
    element.setAttribute('width', width);
    element.setAttribute('height', height);
  }
}

function drawComparedStroke(entry, palette, missingSlopeColor) {
  const { points, slopeBands } = entry.route.geometry;
  const paths = L.layerGroup().addTo(entry.layer);
  if (slopeBands) drawRouteSegments(paths, points, slopeBands.map(band => palette[band] ?? missingSlopeColor), outlineWidth);
  else drawRouteStroke(paths, points, missingSlopeColor, outlineWidth);
  const outlinePaths = paths.getLayers();
  const core = drawRouteStroke(paths, points, 'currentColor', coreWidth).getElement();
  const svg = core.ownerSVGElement;
  const root = core.parentNode;
  const group = L.SVG.create('g');
  const outline = L.SVG.create('g');
  const defs = L.SVG.create('defs');
  const mask = L.SVG.create('mask');
  const background = L.SVG.create('rect');
  const cutout = L.SVG.create('use');
  const id = 'comparison-route-' + ++nextRouteMask;

  group.setAttribute('color', entry.route.color);
  core.setAttribute('id', id);
  mask.setAttribute('id', id + '-outline');
  mask.setAttribute('maskUnits', 'userSpaceOnUse');
  background.setAttribute('fill', '#fff');
  // Reference Leaflet's projected center path so the cutout follows it when panning and zooming.
  cutout.setAttribute('href', '#' + id);
  cutout.setAttribute('color', '#000');
  mask.append(background, cutout);
  defs.appendChild(mask);
  outline.setAttribute('mask', 'url(#' + id + '-outline)');
  for (const path of outlinePaths) outline.appendChild(path.getElement());
  group.append(defs, outline, core);
  root.appendChild(group);

  entry.strokeGroup = group;
  entry.mask = mask;
  entry.maskBackground = background;
  setRouteMaskViewport(entry, svg);
  if (!routeMaskObserver) {
    routeMaskObserver = new MutationObserver(() => {
      for (const route of comparedRoutes.values()) if (route.mask) setRouteMaskViewport(route, svg);
    });
    routeMaskObserver.observe(svg, { attributes: true, attributeFilter: ['viewBox'] });
  }
}

function removeComparedLayers(entry) {
  comparisonLayers.removeLayer(entry.layer);
  entry.strokeGroup.remove();
}

window.setComparedRouteFocus = id => {
  focusedRouteId = id;
  for (const routeId of comparisonOrder) {
    const { strokeGroup, number } = comparedRoutes.get(routeId);
    const dimmed = id !== null && routeId !== id;
    strokeGroup.setAttribute('opacity', dimmed ? 0.35 : 1);
    strokeGroup.parentNode.appendChild(strokeGroup);
    number.setOpacity(dimmed ? 0.45 : 1).setZIndexOffset(dimmed ? 0 : 220);
  }
  const focused = comparedRoutes.get(id)?.strokeGroup;
  if (focused) focused.parentNode.appendChild(focused);
};

window.setComparedRoutes = (order, updated, palette, missingSlopeColor, startLabel, finishLabel) => {
  const hadRoutes = comparedRoutes.size > 0;
  const activeIds = new Set(order);
  for (const [id, entry] of comparedRoutes) {
    if (activeIds.has(id)) continue;
    removeComparedLayers(entry);
    comparedRoutes.delete(id);
  }
  let added = false, finishedPreview = false;
  for (const route of updated) {
    const previous = comparedRoutes.get(route.id);
    if (previous) {
      removeComparedLayers(previous);
      finishedPreview ||= previous.route.geometry.slopeBands === null && route.geometry.slopeBands !== null;
    } else {
      added = true;
    }
    comparedRoutes.set(route.id, { route, bounds: L.latLngBounds(route.geometry.points) });
  }
  comparisonOrder = order;
  bounds = L.latLngBounds([]);
  const waypoints = new Map();
  const endpoints = [];
  for (const id of order) {
    const entry = comparedRoutes.get(id);
    const { points, waypoints: routeWaypoints } = entry.route.geometry;
    bounds.extend(entry.bounds);
    endpoints.push([points[0], points[points.length - 1]]);
    for (const waypoint of routeWaypoints) {
      waypoints.set(JSON.stringify([waypoint.lat, waypoint.lon, waypoint.name]), waypoint);
    }
  }
  const stillAutoFit = lastAutoFit && lastAutoFit.zoom === map.getZoom() && lastAutoFit.center.equals(map.getCenter());
  if (bounds.isValid() && (!hadRoutes || ((added || (finishedPreview && stillAutoFit)) && !map.getBounds().pad(-0.06).contains(bounds)))) {
    window.fitImportedRoute();
    lastAutoFit = { zoom: map.getZoom(), center: map.getCenter() };
  }
  for (const route of updated) {
    const entry = comparedRoutes.get(route.id);
    const { points } = route.geometry;
    entry.layer = L.layerGroup().addTo(comparisonLayers);
    drawComparedStroke(entry, palette, missingSlopeColor);
    const badge = routeMarkerElement('route-comparison-number', route.name);
    badge.style.color = route.color;
    badge.textContent = String(route.number);
    entry.number = routeMarker(points[Math.floor(points.length / 2)], badge, 22, 220).addTo(entry.layer);
  }
  setRouteEndpointPairs(endpoints, startLabel, finishLabel);
  window.setRouteWaypoints([...waypoints.values()]);
  window.setComparedRouteFocus(focusedRouteId);
};
`;
