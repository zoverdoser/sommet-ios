import React, { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { TRACK_COLOR } from '../services/MapTile';
import type { RouteCoordinate } from '../services/RoutePointFilter';
import type { RouteMapWaypoint } from '../services/RouteGpxParser';
import { activityTrackPalette, routeElevationSamples, slopeBands, trackBandColor, TrackPosition } from '../services/TrackSlope';
import { useThemeMode } from '../theme/ThemeModeContext';
import { useV3Theme, v3Spacing } from '../theme/v3';
import { RouteElevationProfile } from './RouteElevationProfile';
import { RouteImportMap } from './RouteImportMap';

export function RouteMapProfile({ points, filtered, waypoints, location, layout }: {
  points: RouteCoordinate[];
  filtered?: RouteCoordinate[] | null;
  waypoints?: RouteMapWaypoint[];
  location?: Pick<RouteCoordinate, 'lat' | 'lon'> | null;
  layout: 'detail' | 'import';
}) {
  const theme = useV3Theme();
  const { isDark } = useThemeMode();
  const [cursor, setCursor] = useState<TrackPosition | null>(null);
  const [showSlope, setShowSlope] = useState(true);
  const samples = useMemo(() => routeElevationSamples(points), [points]);
  const bands = useMemo(() => slopeBands(samples), [samples]);
  const palette = useMemo(() => activityTrackPalette(isDark), [isDark]);
  const colors = useMemo(() => {
    const fallback = samples.some(sample => sample.altitude != null) ? theme.borderStrong : TRACK_COLOR;
    return bands.bands.slice(1).map(band => trackBandColor(palette, bands, band, fallback));
  }, [bands, palette, samples, theme.borderStrong]);
  const detail = layout === 'detail';
  return <View style={[styles.profile, detail && styles.detailProfile]}>
    <RouteImportMap points={points} filtered={filtered} cursor={cursor} colors={showSlope ? colors : null} casing={palette.casing}
      waypoints={waypoints} location={location} compactControls={detail}
      style={detail ? styles.detailMap : styles.importMap}
      slopeEnabled={showSlope} onSlopeChange={!detail && bands.bands.some(band => band != null) ? setShowSlope : undefined} />
    <RouteElevationProfile samples={samples} onSelect={setCursor} />
  </View>;
}

const styles = StyleSheet.create({
  profile: { gap: v3Spacing.small },
  detailProfile: { flexGrow: 1, paddingHorizontal: v3Spacing.page },
  detailMap: { height: 'auto', minHeight: 280, flexGrow: 1, marginHorizontal: -v3Spacing.page },
  importMap: { marginHorizontal: -12 },
});
