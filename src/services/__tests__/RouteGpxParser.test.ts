import { parseRouteGpx } from '../RouteGpxParser';

const route = `<gpx>
  <wpt lat="24" lon="121"><type>Begin</type><name>Start</name></wpt>
  <wpt lat="24.01" lon="121"><name>007</name></wpt>
  <wpt lat="24.015" lon="121" />
  <wpt lat="24.02" lon="121"><name>Water &amp; shade</name><type>Waypoint</type></wpt>
  <wpt lat="24.03" lon="121"><type>End</type></wpt>
  <wpt lat="99" lon="121"><name>Bad coordinate</name></wpt>
  <trk><trkseg>
    <trkpt lat="24" lon="121" />
    <trkpt lat="24.02" lon="121"><name>Water &amp; shade</name></trkpt>
    <trkpt lat="24.025" lon="121"><name>Viewpoint</name></trkpt>
    <trkpt lat="24.03" lon="121" />
  </trkseg></trk>
</gpx>`;

it('keeps actual GPX annotations with optional labels and skips duplicate markers and endpoint tags', () => {
  const parsed = parseRouteGpx(route, 'Route', true);
  expect(parsed.mapWaypoints).toEqual([
    { lat: 24.01, lon: 121, name: '007' },
    { lat: 24.015, lon: 121 },
    { lat: 24.02, lon: 121, name: 'Water & shade' },
    { lat: 24.025, lon: 121, name: 'Viewpoint' },
  ]);
  expect(parsed.waypoints).toEqual([{ latitude: 24.02, longitude: 121, name: 'Water & shade' }]);
});

it('keeps generated watch endpoints out of the annotation layer', () => {
  const parsed = parseRouteGpx('<gpx><rte><rtept lat="24" lon="121"/><rtept lat="25" lon="122"/></rte></gpx>', 'Route', true);
  expect(parsed.waypoints.map(waypoint => waypoint.name)).toEqual(['Start', 'End']);
  expect(parsed.mapWaypoints).toEqual([]);
});
