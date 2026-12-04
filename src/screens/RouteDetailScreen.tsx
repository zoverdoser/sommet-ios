import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, AppState, StyleSheet, View } from 'react-native';
import { RouteProp, useFocusEffect, useRoute } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { RootStackParamList } from '../../App';
import { CompactMetricGrid, CompactMetric } from '../components/CompactMetricGrid';
import { LockableScrollView } from '../components/ScrollLock';
import { RouteMapProfile } from '../components/RouteMapProfile';
import { StatusNote } from '../components/ui/primitives';
import { t } from '../i18n';
import { currentPlace, type DevicePlace } from '../services/DeviceLocation';
import { PendingRoute, routeForPreview } from '../services/NavigationService';
import type { RouteMapWaypoint } from '../services/RouteGpxParser';
import { getLibraryGpx } from '../services/RouteLibrary';
import type { WatchRoute } from '../services/RouteReader';
import { useV3Theme, v3Spacing } from '../theme/v3';

export type RouteDetailParams = { name: string } & (
  { libraryId: string; watchRoute?: never; watchWaypoints?: never } |
  { watchRoute: WatchRoute; watchWaypoints?: RouteMapWaypoint[]; libraryId?: never }
);
type Detail = Pick<PendingRoute, 'points' | 'distanceM' | 'ascentM' | 'descentM'> & {
  mapWaypoints?: RouteMapWaypoint[];
};
const NO_WAYPOINTS: RouteMapWaypoint[] = [];

function useRouteLocation(enabled: boolean) {
  const [location, setLocation] = useState<DevicePlace | null>(null);
  useFocusEffect(useCallback(() => {
    if (!enabled) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let generation = 0;
    async function refresh(request: number) {
      const place = await currentPlace(10000).catch(() => null);
      if (request !== generation) return;
      setLocation(place);
      timer = setTimeout(() => { void refresh(request); }, 8000);
    }
    function stop() {
      generation++;
      if (timer !== undefined) clearTimeout(timer);
    }
    function onAppState(state: typeof AppState.currentState) {
      stop();
      if (state === 'active' || state == null) void refresh(generation);
      else setLocation(null);
    }
    const subscription = AppState.addEventListener('change', onAppState);
    onAppState(AppState.currentState);
    return () => {
      subscription.remove();
      stop();
      setLocation(null);
    };
  }, [enabled]));
  return location;
}

export default function RouteDetailScreen() {
  const { params } = useRoute<RouteProp<RootStackParamList, 'RouteDetail'>>();
  const theme = useV3Theme();
  const { bottom } = useSafeAreaInsets();
  const [libraryRoute, setLibraryRoute] = useState<Detail | null>(null);
  const [error, setError] = useState('');
  const watch = params.watchRoute;

  useEffect(() => {
    if (!params.libraryId) return;
    let active = true;
    setError('');
    setLibraryRoute(null);
    getLibraryGpx(params.libraryId).then(xml => {
      if (active) setLibraryRoute(routeForPreview(xml, params.name, true));
    }).catch(e => { if (active) setError(e?.message ?? t.unknownError); });
    return () => { active = false; };
  }, [params.libraryId, params.name]);

  const detail = useMemo<Detail | null>(() => watch ? {
    ...watch, points: watch.points.map(point => ({ lat: point.latitude, lon: point.longitude, alt: point.altitude })),
    mapWaypoints: params.watchWaypoints,
  } : libraryRoute, [watch, libraryRoute, params.watchWaypoints]);
  const location = useRouteLocation((detail?.points.length ?? 0) > 1);

  if (!detail) return <View style={styles.loading}>
    {error ? <StatusNote tone="error" text={error} /> : <ActivityIndicator color={theme.primary} />}
  </View>;

  const metrics: CompactMetric[] = [
    { key: 'distance', label: 'Distance', value: detail.distanceM >= 1000 ? (detail.distanceM / 1000).toFixed(2) : Math.round(detail.distanceM), unit: detail.distanceM >= 1000 ? 'km' : 'm' },
    { key: 'points', label: t.routeGpsPoints, value: detail.points.length },
  ];
  if (detail.points.some(point => point.alt != null) || detail.ascentM > 0 || detail.descentM > 0) {
    metrics.push({ key: 'ascent', label: 'Elevation gain', value: detail.ascentM, unit: 'm' },
      { key: 'descent', label: 'Elevation loss', value: detail.descentM, unit: 'm' });
  }

  return <LockableScrollView contentInsetAdjustmentBehavior="never"
    contentContainerStyle={[styles.content, { paddingBottom: bottom + v3Spacing.small }]}>
    {detail.points.length > 1 && <RouteMapProfile layout="detail" points={detail.points}
      waypoints={detail.mapWaypoints ?? NO_WAYPOINTS} location={location} />}
    <View style={styles.metrics}>
      <CompactMetricGrid metrics={metrics} />
    </View>
  </LockableScrollView>;
}

const styles = StyleSheet.create({
  loading: { flex: 1, justifyContent: 'center', padding: 12 },
  content: { flexGrow: 1, gap: 9 },
  metrics: { paddingHorizontal: v3Spacing.page },
});
