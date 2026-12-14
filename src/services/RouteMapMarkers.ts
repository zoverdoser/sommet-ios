export const ROUTE_MARKER_STYLES = `
.route-map-marker { background: none; border: 0; pointer-events: none; }
.route-endpoint, .route-location-dot, .route-waypoint-dot {
  box-sizing: border-box;
  display: grid;
  place-items: center;
  border: 2px solid #fff;
  border-radius: 50%;
  box-shadow: 0 1px 4px #10243780;
}
.route-endpoint { width: 24px; height: 24px; }
.route-start { background: #16834e; }
.route-start::after {
  content: ''; margin-left: 2px;
  border: 5px solid transparent; border-right: 0; border-left: 7px solid #fff;
}
.route-finish { background: #352261; }
.route-finish::after {
  content: ''; width: 10px; height: 10px; border: 1px solid #fff; border-radius: 1px;
  background: conic-gradient(#fff 25%, #352261 0 50%, #fff 0 75%, #352261 0);
}
.route-waypoint { display: flex; align-items: center; gap: 4px; width: max-content; height: 10px; }
.route-waypoint-dot { width: 10px; height: 10px; flex: none; background: #a9540f; }
.route-waypoint-label {
  max-width: 132px; padding: 1px 4px; border-radius: 3px;
  font: 600 10px/13px -apple-system, system-ui, sans-serif;
  color: #221b13; background: rgba(255, 255, 255, .62);
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
.route-waypoint-labels-hidden .route-waypoint-label { display: none; }
.route-location-dot { position: relative; width: 14px; height: 14px; background: #0878ef; }
.route-location-dot::before {
  content: ''; position: absolute; inset: -1px; z-index: -1;
  border-radius: 50%; background: #67bdff;
  animation: route-location-pulse 1.9s ease-out infinite;
}
@keyframes route-location-pulse {
  from { opacity: .7; transform: scale(1); }
  to { opacity: 0; transform: scale(3.4); }
}
@media (prefers-reduced-motion: reduce) {
  .route-location-dot::before { animation: none; opacity: .38; transform: scale(1.7); }
}
`;

export const ROUTE_MARKER_SCRIPT = `
const routeEndpoints = L.layerGroup().addTo(map);
const routeWaypoints = L.layerGroup().addTo(map);
let endpointPairs = [], locationMarker;

function routeMarker(position, element, size, zIndexOffset = 0) {
  const icon = L.divIcon({
    className: 'route-map-marker', html: element, iconSize: [size, size], iconAnchor: [size / 2, size / 2],
  });
  return L.marker(position, { icon, zIndexOffset, interactive: false, keyboard: false });
}

function routeMarkerElement(className, label) {
  const element = document.createElement('span');
  element.className = className;
  if (label) {
    element.setAttribute('role', 'img');
    element.setAttribute('aria-label', label);
  }
  return element;
}

function spaceRouteEndpoints() {
  for (const [startMarker, finishMarker] of endpointPairs) {
    const start = map.latLngToLayerPoint(startMarker.getLatLng());
    const finish = map.latLngToLayerPoint(finishMarker.getLatLng());
    const close = start.distanceTo(finish) < 26;
    const offset = close ? (start.x <= finish.x ? 12 : -12) : 0;
    startMarker.getElement().firstElementChild.style.transform = 'translateX(' + -offset + 'px)';
    finishMarker.getElement().firstElementChild.style.transform = 'translateX(' + offset + 'px)';
  }
}
map.on('zoomend', spaceRouteEndpoints);

function setRouteEndpointPairs(pairs, startLabel, finishLabel) {
  routeEndpoints.clearLayers();
  endpointPairs = pairs.filter(positions => positions.length >= 2).map(([start, finish]) => [
    routeMarker(start, routeMarkerElement('route-endpoint route-start', startLabel), 24, 200).addTo(routeEndpoints),
    routeMarker(finish, routeMarkerElement('route-endpoint route-finish', finishLabel), 24, 200).addTo(routeEndpoints),
  ]);
  spaceRouteEndpoints();
}
window.setRouteEndpoints = (positions, startLabel, finishLabel) => setRouteEndpointPairs([positions], startLabel, finishLabel);

window.setRouteWaypoints = waypoints => {
  routeWaypoints.clearLayers();
  for (const { lat, lon, name } of waypoints) {
    if (!Number.isFinite(lat) || Math.abs(lat) > 90 || !Number.isFinite(lon) || Math.abs(lon) > 180) continue;
    const marker = routeMarkerElement('route-waypoint');
    marker.appendChild(routeMarkerElement('route-waypoint-dot'));
    if (name) {
      const label = routeMarkerElement('route-waypoint-label');
      label.textContent = name;
      marker.appendChild(label);
    }
    routeMarker([lat, lon], marker, 10).addTo(routeWaypoints);
  }
};
window.showRouteWaypointLabels = visible => {
  map.getContainer().classList.toggle('route-waypoint-labels-hidden', !visible);
};

window.showRouteWaypoints = visible => {
  if (visible) routeWaypoints.addTo(map);
  else routeWaypoints.remove();
};

window.setRouteLocation = (position, label) => {
  if (!position) {
    if (locationMarker) locationMarker.remove();
    locationMarker = null;
  } else if (locationMarker) {
    locationMarker.setLatLng(position);
  } else {
    locationMarker = routeMarker(position, routeMarkerElement('route-location-dot', label), 14, 400).addTo(map);
  }
};
`;
