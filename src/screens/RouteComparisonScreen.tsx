import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator, FlatList, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { RootStackParamList } from '../../App';
import { RouteImportMap, type ComparedMapRoute } from '../components/RouteImportMap';
import { AdaptiveModal } from '../components/ui/AdaptiveModal';
import Icon from '../components/ui/Icon';
import { NativeSegmentedControl } from '../components/ui/NativeSegmentedControl';
import { Button, FieldRow, StatusNote } from '../components/ui/primitives';
import { t } from '../i18n';
import { useNavigationWatch } from '../navigation/MainTabs';
import { computeDistanceAscentDescent, getCachedNavigation, readOnWatchNavigation } from '../services/NavigationService';
import {
  COMPARISON_COLORS, COMPARISON_LIMIT, comparisonMapGeometry, isComparisonCoordinate, toggleComparisonRoute,
  type ComparisonGeometry, type ComparisonRoute, type ComparisonSelection,
} from '../services/RouteComparison';
import { parseRouteGpx } from '../services/RouteGpxParser';
import { getLibraryGpx, listLibrary, type LibraryRoute } from '../services/RouteLibrary';
import { watchWaypointsForMap } from '../services/RouteMerge';
import type { WatchNavigation } from '../services/RouteReader';
import { activityTrackPalette } from '../services/TrackSlope';
import { useThemeMode } from '../theme/ThemeModeContext';
import { useV3Theme, v3Radius, v3Type } from '../theme/v3';

const SOURCES = ['Library', t.routeOnWatchSection];
const GEOMETRY_CACHE_SIZE = COMPARISON_LIMIT * 2;
type GeometryCache = Map<string | ComparisonRoute, Promise<ComparisonGeometry>>;

async function loadGeometry(option: ComparisonRoute): Promise<ComparisonGeometry> {
  const detail = option.source === 'library'
    ? await getLibraryGpx(option.libraryId).then(xml => {
        const route = parseRouteGpx(xml, option.name, true);
        return {
          ...computeDistanceAscentDescent(route.points),
          points: route.points.map(({ latitude: lat, longitude: lon, elevation: alt }) => ({ lat, lon, alt })),
          waypoints: route.mapWaypoints ?? [],
        };
      })
    : {
        ...option.route,
        points: option.route.points.map(point => ({ lat: point.latitude, lon: point.longitude, alt: point.altitude })),
        waypoints: watchWaypointsForMap(option.route, option.waypoints),
      };
  const points = detail.points.filter(isComparisonCoordinate);
  if (points.length < 2) throw new Error('Route has fewer than two valid coordinates');
  const hasAltitude = points.some(point => point.alt != null && Number.isFinite(point.alt));
  return {
    map: comparisonMapGeometry(points, detail.waypoints), distanceM: detail.distanceM,
    ascentM: hasAltitude || detail.ascentM > 0 ? detail.ascentM : null,
  };
}

function cachedGeometry(cache: GeometryCache, route: ComparisonRoute) {
  const key = route.source === 'library' ? JSON.stringify([route.libraryId, route.revision]) : route;
  const previous = cache.get(key);
  const pending = previous ?? loadGeometry(route).catch(error => {
    if (cache.get(key) === pending) cache.delete(key);
    throw error;
  });
  cache.delete(key);
  cache.set(key, pending);
  if (cache.size > GEOMETRY_CACHE_SIZE) cache.delete(cache.keys().next().value!);
  return pending;
}

function RouteGeometryLoader({ entry, cache, onLoaded }: {
  entry: ComparisonSelection;
  cache: GeometryCache;
  onLoaded: (entry: ComparisonSelection, geometry: ComparisonGeometry | null) => void;
}) {
  useEffect(() => {
    let active = true;
    cachedGeometry(cache, entry.route).then(geometry => { if (active) onLoaded(entry, geometry); })
      .catch(() => { if (active) onLoaded(entry, null); });
    return () => { active = false; };
  }, [cache, entry, onLoaded]);
  return null;
}

function routeMetrics(distanceM: number, ascentM: number | null): string {
  const distance = distanceM >= 1000 ? `${(distanceM / 1000).toFixed(1)} km` : `${Math.round(distanceM)} m`;
  return ascentM == null ? distance : `${distance} · ↑ ${Math.round(ascentM)} m`;
}

function RouteNumber({ slot }: { slot: number }) {
  const color = COMPARISON_COLORS[slot];
  return <View style={[styles.number, { borderColor: color }]}>
    <Text style={[styles.numberText, { color }]}>{slot + 1}</Text>
  </View>;
}

function SlopeLegend({ palette }: { palette: Record<string, string> }) {
  const theme = useV3Theme();
  return <View pointerEvents="none" style={[styles.legend, { backgroundColor: theme.card }]}>
    <Text style={[styles.legendText, { color: theme.text, fontWeight: '700' }]}>{t.routeComparisonSlope}</Text>
    {[[t.routeComparisonDownhill, palette.down], [t.routeComparisonGentle, palette.z1], [t.routeComparisonSteep, palette.z5]].map(([label, color]) => (
      <View key={label} style={styles.legendItem}>
        <View style={[styles.legendDot, { backgroundColor: color }]} />
        <Text style={[styles.legendText, { color: theme.text }]}>{label}</Text>
      </View>
    ))}
  </View>;
}

export default function RouteComparisonScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const theme = useV3Theme();
  const { isDark } = useThemeMode();
  const { bottom } = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const { watch } = useNavigationWatch();
  const geometryCache = useRef<GeometryCache>(new Map()).current;
  const [selection, setSelection] = useState<ComparisonSelection[]>([]);
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [libraryRefresh, setLibraryRefresh] = useState(0);
  const [source, setSource] = useState(0);
  const [query, setQuery] = useState('');
  const [library, setLibrary] = useState<LibraryRoute[]>([]);
  const [watchData, setWatchData] = useState<WatchNavigation | null>(null);
  const [watchFresh, setWatchFresh] = useState(false);
  const [watchCacheLoading, setWatchCacheLoading] = useState(true);
  const [watchReadLoading, setWatchReadLoading] = useState(false);
  const [watchError, setWatchError] = useState('');
  const [watchRequested, setWatchRequested] = useState(false);
  const [watchRetry, setWatchRetry] = useState(0);

  const openPicker = useCallback(() => {
    setQuery('');
    setPickerOpen(true);
    setLibraryRefresh(revision => revision + 1);
  }, []);
  const closePicker = useCallback(() => setPickerOpen(false), []);
  useLayoutEffect(() => {
    navigation.setOptions({ headerRight: () => (
      <Pressable accessibilityRole="button" accessibilityLabel={t.routeComparisonChoose} onPress={openPicker}
        style={styles.addButton}>
        <View style={[styles.addPill, { backgroundColor: theme.primary }]}>
          <Text style={[styles.addText, { color: theme.background }]}>{t.routeComparisonAdd}</Text>
        </View>
      </Pressable>
    ) });
  }, [navigation, openPicker, theme.background, theme.primary]);

  useEffect(() => {
    let active = true;
    getCachedNavigation().then(cached => {
      if (active) {
        setWatchData(current => current ?? cached);
        setWatchCacheLoading(false);
      }
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    listLibrary().then(routes => { if (active) setLibrary(routes); });
    return () => { active = false; };
  }, [libraryRefresh]);

  // Defer hardware access until this source is shown. Keep the cached snapshot selectable while reading.
  useEffect(() => {
    if (!watch) {
      setWatchFresh(false);
      setWatchReadLoading(false);
      return;
    }
    if (!watchRequested || watchFresh) return;
    let active = true;
    setWatchReadLoading(true);
    setWatchError('');
    readOnWatchNavigation().then(data => {
      if (!active) return;
      setWatchData(data);
      setWatchFresh(true);
      setWatchReadLoading(false);
    }).catch((cause: unknown) => {
      if (!active) return;
      setWatchError(t.routeOnWatchError(cause instanceof Error ? cause.message : t.unknownError));
      setWatchReadLoading(false);
    });
    return () => { active = false; };
  }, [watch, watchRequested, watchFresh, watchRetry]);

  const libraryOptions = useMemo<ComparisonRoute[]>(() => library.map(route => ({
    id: `library:${route.id}`, libraryId: route.id, source: 'library', name: route.name,
    revision: route.sha1 ?? route.hash, preview: route.preview,
    distanceM: route.distanceMeters, ascentM: route.ascentMeters,
  })), [library]);
  const watchOptions = useMemo<ComparisonRoute[]>(() => {
    if (!watchData) return [];
    const names = new Map<string, number>();
    return watchData.routes.filter(route => route.points.length >= 2).map(route => {
      const occurrence = (names.get(route.name) ?? 0) + 1;
      names.set(route.name, occurrence);
      return {
        id: JSON.stringify(['watch', route.name, occurrence]), source: 'watch', name: route.name,
        distanceM: route.distanceM, ascentM: route.ascentM, route, waypoints: watchData.waypoints,
      };
    });
  }, [watchData]);

  const palette = useMemo(() => activityTrackPalette(isDark), [isDark]);
  const slopeColors = useMemo(() => [palette.down, palette.z1, palette.z2, palette.z3, palette.z4, palette.z5], [palette]);
  const mapRoutes = useMemo<ComparedMapRoute[]>(() => selection.flatMap(({ route, slot, geometry, preview }) => {
    const map = geometry?.map ?? preview;
    return map ? [{ id: route.id, name: route.name, number: slot + 1, color: COMPARISON_COLORS[slot], geometry: map }] : [];
  }), [selection]);

  const changeSelection = useCallback((route: ComparisonRoute) => {
    setError('');
    setFocusedId(current => current === route.id ? null : current);
    setSelection(current => toggleComparisonRoute(current, route));
  }, []);
  const onLoaded = useCallback((entry: ComparisonSelection, geometry: ComparisonGeometry | null) => {
    setSelection(current => current.flatMap(item => item !== entry ? [item] : geometry ? [{ ...item, geometry }] : []));
    if (!geometry) setError(t.routeComparisonReadFailed(entry.route.name));
  }, []);

  const normalizedQuery = query.trim().toLocaleLowerCase();
  const filtered = (source === 0 ? libraryOptions : watchOptions)
    .filter(route => route.name.toLocaleLowerCase().includes(normalizedQuery));
  const atLimit = selection.length === COMPARISON_LIMIT;
  const count = `${selection.length} / ${COMPARISON_LIMIT}`;
  const watchLoading = watchCacheLoading || (watch && watchReadLoading);
  const cachedWatch = source === 1 && watchData !== null && !watchFresh;
  const emptyPickerLabel = source === 1 && !watch && !watchData ? t.routeComparisonWatchOffline
    : normalizedQuery ? t.routeComparisonNoResults
    : source === 1 ? t.routeOnWatchEmptyTitle : t.routeLibraryEmptyTitle;

  return <View style={styles.screen}>
    <View style={styles.mapArea}>
      <RouteImportMap comparison={mapRoutes} focusedRouteId={focusedId} slopeColors={slopeColors}
        missingSlopeColor={isDark ? '#C6CAD5' : '#555D6D'} compactControls style={styles.map} />
      {mapRoutes.length > 0 && <SlopeLegend palette={palette} />}
    </View>
    <View style={[styles.selectedPanel, { backgroundColor: theme.card, paddingBottom: Math.max(10, bottom) }]}>
      <View style={styles.rowBetween}>
        <Text accessibilityRole="header" style={[styles.heading, { color: theme.text }]}>{t.routeComparisonSelected}</Text>
        <Text accessibilityLiveRegion="polite" style={[styles.count, { color: theme.mutedText }]}>{count}</Text>
      </View>
      {error && !pickerOpen ? <StatusNote tone="error" text={error} /> : null}
      {selection.length === 0 ? <View style={styles.emptySelection}>
        <Text style={[styles.secondary, { color: theme.mutedText }]}>{t.routeComparisonEmpty}</Text>
        <Button label={t.routeComparisonChoose} grow={false} onPress={openPicker} />
      </View> : <ScrollView style={{ maxHeight: Math.min(300, height * 0.33) }}>
        {selection.map(entry => {
          const { route, slot, geometry } = entry;
          const focused = focusedId === route.id;
          return <View key={route.id} style={[styles.selectedRow, { borderColor: theme.border, backgroundColor: focused ? theme.cardNested : theme.card }]}>
            {!geometry && <RouteGeometryLoader entry={entry} cache={geometryCache} onLoaded={onLoaded} />}
            <Pressable style={styles.selectedAction} accessibilityRole="button"
              accessibilityState={{ selected: focused, busy: !geometry, disabled: !geometry }} disabled={!geometry}
              onPress={() => setFocusedId(current => current === route.id ? null : route.id)}>
              <RouteNumber slot={slot} />
              <View style={styles.routeText}>
                <Text numberOfLines={1} style={[styles.routeName, { color: theme.text }]}>{route.name}</Text>
                <Text style={[styles.secondary, { color: theme.mutedText }]}>
                  {SOURCES[route.source === 'library' ? 0 : 1]} · {geometry ? routeMetrics(geometry.distanceM, geometry.ascentM) : t.loading}
                </Text>
              </View>
            </Pressable>
            <Pressable accessibilityLabel={t.routeComparisonRemove(route.name)} accessibilityRole="button"
              onPress={() => changeSelection(route)} style={styles.removeButton}>
              <Icon name="close" size={18} color={theme.mutedText} />
            </Pressable>
          </View>;
        })}
      </ScrollView>}
    </View>

    <AdaptiveModal visible={pickerOpen} transparent animationType="slide" onRequestClose={closePicker}>
      <KeyboardAvoidingView behavior="padding" style={styles.modal}>
        <Pressable accessibilityLabel={t.close} accessibilityRole="button" onPress={closePicker} style={StyleSheet.absoluteFill} />
        <View accessibilityViewIsModal style={[styles.picker, {
          backgroundColor: theme.card, height: height * 0.70, paddingBottom: Math.max(10, bottom),
        }]}>
          <View style={styles.rowBetween}>
            <Text accessibilityRole="header" style={[styles.heading, { color: theme.text }]}>{t.routeComparisonChoose}</Text>
            <Button label={t.routeComparisonDone} variant="text" grow={false} onPress={closePicker} />
          </View>
          <Text accessibilityLiveRegion="polite" style={[styles.count, { color: theme.mutedText }]}>{count}</Text>
          <FieldRow icon="search" accessibilityLabel={t.routeComparisonSearch} placeholder={t.routeComparisonSearch}
            value={query} onChangeText={setQuery} autoCorrect={false} returnKeyType="search" />
          <NativeSegmentedControl style={styles.segment} options={SOURCES} index={source} onChange={index => {
            setSource(index);
            if (index === 1) setWatchRequested(true);
          }} />
          {atLimit && <StatusNote tone="warning" closable={false} text={t.routeComparisonMax(COMPARISON_LIMIT)} />}
          {error ? <StatusNote tone="error" text={error} /> : null}
          {cachedWatch && <Text style={[styles.secondary, { color: theme.mutedText }]}>{t.routeComparisonWatchCached}</Text>}
          {source === 1 && watch && watchError ? <View style={styles.rowBetween}>
            <Text style={[styles.secondary, styles.routeText, { color: theme.error }]}>{watchError}</Text>
            <Button label={t.retry} variant="text" grow={false} onPress={() => setWatchRetry(value => value + 1)} />
          </View> : null}
          <FlatList data={filtered} keyExtractor={route => route.id} keyboardShouldPersistTaps="handled"
            ListEmptyComponent={source === 1 && watchLoading && !watchData
              ? <ActivityIndicator style={styles.listEmpty} color={theme.primary} />
              : <Text style={[styles.listEmpty, styles.secondary, { color: theme.mutedText }]}>
                  {emptyPickerLabel}
                </Text>}
            renderItem={({ item }) => {
              const selected = selection.find(entry => entry.route.id === item.id);
              const disabled = atLimit && !selected;
              return <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: !!selected, disabled }} disabled={disabled}
                onPress={() => changeSelection(item)} style={[styles.pickerRow, { borderColor: theme.border, opacity: disabled ? 0.5 : 1 }]}>
                {selected && <RouteNumber slot={selected.slot} />}
                <View style={styles.routeText}>
                  <Text numberOfLines={1} style={[styles.routeName, { color: theme.text }]}>{item.name}</Text>
                  <Text style={[styles.secondary, { color: theme.mutedText }]}>{routeMetrics(item.distanceM, item.ascentM > 0 ? item.ascentM : null)}</Text>
                </View>
                {selected && !selected.geometry && <ActivityIndicator size="small" color={theme.mutedText} />}
                <View style={[styles.checkbox, { borderColor: selected ? theme.primary : theme.mutedText, backgroundColor: selected ? theme.primary : 'transparent' }]}>
                  {selected && <Icon name="check" size={15} color={theme.background} />}
                </View>
              </Pressable>;
            }} />
        </View>
      </KeyboardAvoidingView>
    </AdaptiveModal>
  </View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  mapArea: { flex: 1 },
  map: { flex: 1, height: 'auto' },
  addButton: { minHeight: 44, justifyContent: 'center' },
  addPill: { borderRadius: 9, paddingHorizontal: 10, paddingVertical: 6 },
  addText: { fontSize: v3Type.label, fontWeight: '700' },
  legend: { position: 'absolute', bottom: 17, left: 44, borderRadius: 6, paddingHorizontal: 7, paddingVertical: 5, flexDirection: 'row', gap: 7, flexWrap: 'wrap', maxWidth: '78%' },
  legendItem: { flexDirection: 'row', gap: 3, alignItems: 'center' },
  legendText: { fontSize: v3Type.tiny },
  legendDot: { width: 7, height: 7, borderRadius: 4 },
  selectedPanel: { borderTopLeftRadius: v3Radius.card, borderTopRightRadius: v3Radius.card, marginTop: -6, paddingHorizontal: 15, paddingTop: 12, gap: 8 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  heading: { fontSize: v3Type.heading, fontWeight: '700', flexShrink: 1 },
  count: { fontSize: v3Type.body, fontVariant: ['tabular-nums'] },
  selectedRow: { flexDirection: 'row', alignItems: 'center', borderTopWidth: StyleSheet.hairlineWidth },
  selectedAction: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 54, paddingVertical: 6 },
  number: { borderWidth: 2, width: 28, height: 28, borderRadius: 14, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  numberText: { fontSize: v3Type.label, fontWeight: '700' },
  routeText: { flex: 1, gap: 2 },
  routeName: { fontSize: v3Type.body, fontWeight: '600' },
  secondary: { fontSize: v3Type.caption },
  removeButton: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  emptySelection: { alignItems: 'flex-start', gap: 10, paddingBottom: 6 },
  modal: { flex: 1, justifyContent: 'flex-end', backgroundColor: '#0007' },
  picker: { width: '100%', maxWidth: 620, alignSelf: 'center', flexShrink: 1, borderTopLeftRadius: v3Radius.sheet, borderTopRightRadius: v3Radius.sheet, paddingHorizontal: 16, paddingTop: 10, gap: 8 },
  segment: { height: 36 },
  pickerRow: { minHeight: 54, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 7, borderBottomWidth: StyleSheet.hairlineWidth },
  checkbox: { width: 22, height: 22, borderRadius: 5, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  listEmpty: { marginVertical: 18 },
});
