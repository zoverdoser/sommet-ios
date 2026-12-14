import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TouchableOpacity, View, type StyleProp, type ViewStyle } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { WebView } from 'react-native-webview';
import { getMapProvider, MapProvider } from '../services/MapProviderService';
import { mapTileLayersJs } from '../services/MapHtml';
import { TILE_CACHE_DIR_URI } from '../services/TileCache';
import { LEAFLET_STYLE_TAG, LEAFLET_INJECT_JS } from '../services/leafletInline';
import { mapWebViewFileProps, writeMapPage } from '../services/mapWebView';
import { RouteCoordinate } from '../services/RoutePointFilter';
import type { RouteMapWaypoint } from '../services/RouteGpxParser';
import type { ComparisonMapGeometry } from '../services/RouteComparison';
import { ROUTE_MARKER_SCRIPT, ROUTE_MARKER_STYLES } from '../services/RouteMapMarkers';
import { ROUTE_COMPARISON_MAP_SCRIPT, ROUTE_COMPARISON_MAP_STYLES, ROUTE_PATH_SCRIPT } from '../services/RouteMapPaths';
import { ROUTE_CONTOUR_LAYER_SCRIPT } from '../services/RouteContourLayer';
import { t } from '../i18n';
import { useV3Theme } from '../theme/v3';
import { useScrollLock } from './ScrollLock';
import { MapSlopeControl } from './MapSlopeControl';
import type { TrackPosition } from '../services/TrackSlope';
import Icon from './ui/Icon';

const COMPACT_LAYER_STYLES = `
.leaflet-top.leaflet-right .leaflet-control-layers { margin: 8px 8px 0 0; }
.leaflet-control-layers-expanded { padding: 2px 5px; font-size: 10px; border-radius: 6px; }
.leaflet-control-layers label { display: flex; align-items: center; gap: 3px; min-height: 19px; }
.leaflet-control-layers-selector { position: static; width: 11px; height: 11px; margin: 0; }
`;

function mapHtml(provider: MapProvider, compactControls: boolean, comparison: boolean) {
  return `<!doctype html><html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no">
${LEAFLET_STYLE_TAG}
<script>${LEAFLET_INJECT_JS}</script>
<style>html,body,#map{height:100%;width:100%;margin:0;background:#222934}#map{touch-action:none}
${ROUTE_MARKER_STYLES}
${comparison ? ROUTE_COMPARISON_MAP_STYLES : ''}
${compactControls ? COMPACT_LAYER_STYLES : ''}</style>
</head><body><div id="map"></div><script>
const map = L.map('map', { zoomControl: false, doubleClickZoom: false });
${compactControls ? ROUTE_CONTOUR_LAYER_SCRIPT : ''}
${mapTileLayersJs(provider, TILE_CACHE_DIR_URI, compactControls ? `{ ${JSON.stringify(t.routeMapContours)}: routeContours }` : 'null')}
${ROUTE_MARKER_SCRIPT}
${ROUTE_PATH_SCRIPT}
const original = L.layerGroup().addTo(map);
const overlay = L.polyline([], { color: '#FFFFFF', weight: 1.6, interactive: false }).addTo(map);
let bounds, cursor, points = [];
window.setRouteCursor = position => {
  if (cursor) { map.removeLayer(cursor); cursor = null; }
  if (position) cursor = L.circleMarker(position, { radius: 6, color: '#ffffff', weight: 2, fillColor: '#3887D8', fillOpacity: 1, interactive: false }).addTo(map);
};
window.fitImportedRoute = () => {
  if (bounds && bounds.isValid()) map.fitBounds(bounds, { padding: [23, 23], maxZoom: 17, animate: ${comparison ? 'false' : 'undefined'} });
};
window.zoomImportedRoute = delta => map.setZoom(map.getZoom() + delta);
window.setImportedRoute = coordinates => {
  points = coordinates;
  bounds = L.latLngBounds(points);
  window.fitImportedRoute();
};
window.colorImportedRoute = (colors, casing) => {
  original.clearLayers();
  drawRoutePath(original, points, colors, casing, 4, 2.7);
  overlay.bringToFront();
  if (cursor) cursor.bringToFront();
};
window.drawFilteredRoute = points => overlay.setLatLngs(points).bringToFront();
${comparison ? ROUTE_COMPARISON_MAP_SCRIPT : ''}
const view = map.getContainer();
const post = message => window.ReactNativeWebView.postMessage(message);
let start, previous, lastTouchZoom = 0;
view.addEventListener('touchstart', event => {
  post('lock');
  if (event.touches.length !== 1) {
    start = previous = null;
    return;
  }
  const touch = event.touches[0];
  start = { x: touch.clientX, y: touch.clientY, time: Date.now() };
}, { passive: true });
view.addEventListener('touchmove', event => {
  post('lock');
  const touch = event.touches[0];
  if (start && (event.touches.length !== 1 || Math.hypot(touch.clientX - start.x, touch.clientY - start.y) > 12)) {
    start = previous = null;
  }
}, { passive: true });
view.addEventListener('touchend', event => {
  if (event.touches.length) return;
  post('unlock');
  const tap = start;
  start = null;
  const endedAt = Date.now();
  if (!tap || endedAt - tap.time > 300) { previous = null; return; }
  if (previous && tap.time - previous.endedAt < 400 && Math.hypot(tap.x - previous.x, tap.y - previous.y) < 28) {
    lastTouchZoom = endedAt;
    previous = null;
    map.setZoomAround(map.mouseEventToContainerPoint({ clientX: tap.x, clientY: tap.y }), map.getZoom() + 1);
  } else {
    previous = { ...tap, endedAt };
  }
}, { passive: true });
view.addEventListener('touchcancel', event => {
  start = previous = null;
  if (!event.touches.length) post('unlock');
}, { passive: true });
map.on('dblclick', event => {
  if (Date.now() - lastTouchZoom > 500) map.setZoomAround(event.containerPoint, map.getZoom() + 1);
});
${comparison ? "window.ReactNativeWebView?.postMessage('route-map-ready');" : ''}
</script></body></html>`;
}

const coords = (points: RouteCoordinate[]) => points.map(point => [point.lat, point.lon]);

type SingleRouteMap = {
  points: RouteCoordinate[];
  colors: string[] | null;
  casing: string;
  filtered?: RouteCoordinate[] | null;
  cursor?: TrackPosition | null;
  waypoints?: RouteMapWaypoint[];
};

export type ComparedMapRoute = {
  id: string;
  name: string;
  number: number;
  color: string;
  geometry: ComparisonMapGeometry;
};

export function RouteImportMap({
  route, comparison, focusedRouteId = null, slopeColors, missingSlopeColor,
  location, style, compactControls = false, slopeEnabled = true, onSlopeChange,
}: {
  location?: Pick<RouteCoordinate, 'lat' | 'lon'> | null;
  style?: StyleProp<ViewStyle>;
  compactControls?: boolean;
  slopeEnabled?: boolean;
  onSlopeChange?: (enabled: boolean) => void;
} & ({ route: SingleRouteMap; comparison?: never; focusedRouteId?: never; slopeColors?: never; missingSlopeColor?: never } |
    { route?: never; comparison: ComparedMapRoute[]; focusedRouteId: string | null; slopeColors: string[]; missingSlopeColor: string })) {
  const { points, colors, casing, filtered, cursor, waypoints } = route ?? {};
  const isComparison = comparison !== undefined;
  const theme = useV3Theme();
  const lock = useScrollLock();
  const held = useRef(false);
  const web = useRef<WebView>(null);
  const sentComparison = useRef<{ routes: ComparedMapRoute[]; colors: string[]; missing: string } | null>(null);
  const [uri, setUri] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [waypointLabelsVisible, setWaypointLabelsVisible] = useState(true);
  const showRouteMarkers = isComparison || waypoints !== undefined;
  const hasToggleableWaypoints = comparison
    ? comparison.some(entry => entry.geometry.waypoints.length > 0)
    : waypoints?.some(waypoint => !!waypoint.name) ?? false;
  const source = useMemo(() => uri ? { uri } : null, [uri]);

  const unlock = useCallback(() => {
    if (held.current) {
      held.current = false;
      lock.unlock();
    }
  }, [lock]);
  useFocusEffect(useCallback(() => {
    let active = true;
    const page = isComparison ? 'comparison' : compactControls ? 'detail' : 'import';
    const initialProvider = page === 'import' ? getMapProvider() : Promise.resolve<MapProvider>('osm');
    initialProvider.then(provider => writeMapPage(mapHtml(provider, compactControls, isComparison), `sommet_route_${page}_${provider}.html`))
      .then(next => { if (active) setUri(next); }).catch(() => {});
    return () => { active = false; unlock(); };
  }, [compactControls, isComparison, unlock]));

  useEffect(() => {
    if (ready && points) {
      const positions = JSON.stringify(coords(points));
      const edgePoints = points.length > 1 ? coords([points[0], points[points.length - 1]]) : [];
      const endpoints = showRouteMarkers
        ? `window.setRouteEndpoints(${JSON.stringify(edgePoints)},${JSON.stringify(t.routeStartMarker)},${JSON.stringify(t.routeFinishMarker)});`
        : '';
      web.current?.injectJavaScript(`window.setImportedRoute(${positions});${endpoints}true;`);
    }
  }, [ready, points, showRouteMarkers]);

  useEffect(() => {
    if (ready && points) web.current?.injectJavaScript(`window.colorImportedRoute(${JSON.stringify(colors)},${JSON.stringify(casing)});true;`);
  }, [ready, points, colors, casing]);

  useEffect(() => {
    if (ready && points) web.current?.injectJavaScript(`window.drawFilteredRoute(${JSON.stringify(coords(filtered ?? []))});true;`);
  }, [ready, points, filtered]);

  useEffect(() => {
    if (ready && points) web.current?.injectJavaScript(`window.setRouteCursor(${JSON.stringify(cursor ? [cursor.lat, cursor.lon] : null)});true;`);
  }, [ready, cursor, points, filtered]);

  useEffect(() => {
    if (ready && waypoints) web.current?.injectJavaScript(`window.setRouteWaypoints(${JSON.stringify(waypoints)});true;`);
  }, [ready, waypoints]);

  useEffect(() => {
    if (!ready || !showRouteMarkers) return;
    const control = isComparison ? 'showRouteWaypoints' : 'showRouteWaypointLabels';
    web.current?.injectJavaScript(`window.${control}(${waypointLabelsVisible});true;`);
  }, [ready, isComparison, showRouteMarkers, waypointLabelsVisible]);

  useEffect(() => {
    if (!ready || !web.current || !comparison || !slopeColors || !missingSlopeColor) return;
    const previous = sentComparison.current;
    const oldRoutes = previous?.routes ?? [];
    const changed = comparison.filter(route => {
      const old = oldRoutes.find(entry => entry.id === route.id);
      return !old || route.geometry !== old.geometry || route.number !== old.number || route.name !== old.name || route.color !== old.color
        || previous?.colors !== slopeColors || previous?.missing !== missingSlopeColor;
    });
    const order = comparison.map(route => route.id);
    if (changed.length === 0 && order.length === oldRoutes.length && order.every((id, index) => oldRoutes[index].id === id)) return;
    const args = [order, changed, slopeColors, missingSlopeColor, t.routeStartMarker, t.routeFinishMarker];
    web.current.injectJavaScript(`window.setComparedRoutes(${args.map(value => JSON.stringify(value)).join(',')});true;`);
    sentComparison.current = { routes: comparison, colors: slopeColors, missing: missingSlopeColor };
  }, [ready, comparison, slopeColors, missingSlopeColor]);

  useEffect(() => {
    if (ready && isComparison) web.current?.injectJavaScript(`window.setComparedRouteFocus(${JSON.stringify(focusedRouteId)});true;`);
  }, [ready, isComparison, focusedRouteId]);

  useEffect(() => {
    if (ready && showRouteMarkers) {
      const position = location ? [location.lat, location.lon] : null;
      web.current?.injectJavaScript(`window.setRouteLocation(${JSON.stringify(position)},${JSON.stringify(t.routeCurrentLocation)});true;`);
    }
  }, [ready, showRouteMarkers, location]);

  return (
    <View style={[styles.frame, { backgroundColor: theme.surface }, style]}>
      {source && <WebView
        ref={web}
        source={source}
        originWhitelist={['file://*']}
        style={[styles.map, { backgroundColor: theme.surface }]}
        {...mapWebViewFileProps()}
        scrollEnabled={false}
        bounces={false}
        userAgent="Sommet/2.0"
        onLoadStart={() => { sentComparison.current = null; setReady(false); }}
        onLoad={() => setReady(true)}
        onMessage={event => {
          const message = event.nativeEvent.data;
          // The comparison script can draw before WebView finishes loading the basemap images.
          if (message === 'route-map-ready') setReady(true);
          if (message === 'lock' && !held.current) { held.current = true; lock.lock(); }
          if (message === 'unlock') unlock();
        }}
        onError={unlock}
      />}
      {onSlopeChange && <MapSlopeControl value={slopeEnabled} onValueChange={onSlopeChange} />}
      <View style={[styles.controls, compactControls && styles.compactControls]}>
        {[
          { label: 'Zoom in', text: '+', script: 'window.zoomImportedRoute(1)' },
          { label: 'Zoom out', text: '−', script: 'window.zoomImportedRoute(-1)' },
          { label: isComparison ? 'Fit all routes' : 'Fit route', text: 'All', script: 'window.fitImportedRoute()' },
        ].map(control => (
          <TouchableOpacity accessibilityRole="button" accessibilityLabel={control.label} key={control.label}
            onPress={() => web.current?.injectJavaScript(`${control.script};true;`)}
            style={compactControls && styles.compactZoomTarget}>
            <View style={[styles.control, compactControls && styles.compactControl, { backgroundColor: theme.card }]}>
              <Text style={{ color: theme.text, fontWeight: '700', fontSize: (control.text === 'All' ? 12 : 20) * (compactControls ? 0.85 : 1) }}>
                {control.text}
              </Text>
            </View>
          </TouchableOpacity>
        ))}
      </View>
      {showRouteMarkers && (
        <Pressable
          accessibilityRole="switch"
          accessibilityLabel={isComparison ? t.routeComparisonShowWaypoints : t.routeShowWaypointLabels}
          accessibilityState={{ checked: hasToggleableWaypoints && waypointLabelsVisible, disabled: !hasToggleableWaypoints || !ready }}
          disabled={!hasToggleableWaypoints || !ready}
          hitSlop={compactControls ? 7 : undefined}
          onPress={() => setWaypointLabelsVisible(visible => !visible)}
          style={[styles.waypointToggle, compactControls && styles.compactWaypointToggle,
            { backgroundColor: theme.card, borderColor: theme.border }]}>
          <Icon name="poi" size={compactControls ? 16 : 20}
            color={hasToggleableWaypoints && waypointLabelsVisible ? theme.primary : theme.mutedText} />
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { height: 280, overflow: 'hidden' },
  map: { flex: 1 },
  controls: { position: 'absolute', top: 8, left: 8, gap: 4 },
  compactControls: { top: 4, left: 4, gap: 0 },
  control: { width: 36, height: 36, borderRadius: 7, alignItems: 'center', justifyContent: 'center' },
  compactZoomTarget: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  compactControl: { width: 28, height: 28, borderRadius: 6 },
  waypointToggle: {
    position: 'absolute', left: 8, bottom: 8, width: 44, height: 44,
    alignItems: 'center', justifyContent: 'center', borderRadius: 7, borderWidth: StyleSheet.hairlineWidth,
  },
  compactWaypointToggle: { width: 30, height: 30, borderRadius: 6 },
});
