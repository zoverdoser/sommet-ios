import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line, Path, Text as SvgText } from 'react-native-svg';
import type { RuleSeries } from '../../services/RuleOutputs';
import type { V3Colors } from '../../theme/v3';
import { niceTicks } from '../chartTicks';

const { fmtClock } = require('../../config/activityViewLogic') as { fmtClock: (seconds: number) => string };
const HEIGHT = 144;
const RIGHT = 10;
const TOP = 10;
const BOTTOM = HEIGHT - 10;

export default function RuleOutputChart({ series, theme }: { series: RuleSeries; theme: V3Colors }) {
  const [width, setWidth] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const { times, values } = series;
  const plot = useMemo(() => {
    let min = values[0], max = values[0], end = 0;
    values.forEach((value, index) => {
      min = Math.min(min, value);
      max = Math.max(max, value);
      end = Math.max(end, times[index]);
    });
    if (min === max) { min -= 1; max += 1; }
    const { ticks, decimals } = niceTicks(min, max);
    const grid = ticks.map(value => ({ value, label: value.toFixed(decimals) }));
    const left = 12 + Math.max(0, ...grid.map(tick => tick.label.length)) * 6;
    const right = Math.max(left + 1, width - RIGHT);
    const yAt = (value: number) => BOTTOM - (value - min) / (max - min) * (BOTTOM - TOP);
    const points = values.map((value, index) => ({
      x: left + (end ? times[index] / end : 0) * (right - left),
      y: yAt(value),
    }));
    const line = points.map(({ x, y }, index) => `${index ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
    return { points, line, grid, yAt, left, right, end };
  }, [times, values, width]);

  const pick = (x: number) => {
    if (x < plot.left - 10 || x > plot.right + 10) return;
    let nearest = 0;
    plot.points.forEach((point, index) => {
      if (Math.abs(point.x - x) < Math.abs(plot.points[nearest].x - x)) nearest = index;
    });
    setSelected(nearest);
  };
  const picked = selected !== null && selected < values.length ? selected : null;
  const marker = picked === null ? (values.length === 1 ? plot.points[0] : null) : plot.points[picked];

  return (
    <View style={styles.chart}>
      <View style={styles.axis}>
        <Text style={[styles.label, { color: theme.text }]}>{series.label}</Text>
        {picked !== null && <Text style={[styles.caption, { color: theme.mutedText }]}>
          {fmtClock(times[picked])} · {values[picked]}
        </Text>}
      </View>
      <View
        onLayout={event => setWidth(Math.round(event.nativeEvent.layout.width))}
        onStartShouldSetResponder={() => true}
        onResponderGrant={event => pick(event.nativeEvent.locationX)}
        onResponderMove={event => pick(event.nativeEvent.locationX)}
        style={{ height: HEIGHT }}
      >
        {width > 0 && <Svg width={width} height={HEIGHT} pointerEvents="none">
          {plot.grid.map(tick => (
            <React.Fragment key={tick.label}>
              <Line x1={plot.left} x2={plot.right} y1={plot.yAt(tick.value)} y2={plot.yAt(tick.value)} stroke={theme.border} />
              <SvgText x={plot.left - 5} y={plot.yAt(tick.value) + 3} textAnchor="end" fontSize={10} fill={theme.mutedText}>
                {tick.label}
              </SvgText>
            </React.Fragment>
          ))}
          <Path d={plot.line} stroke={theme.accent} strokeWidth={1.75} strokeLinejoin="round" fill="none" />
          {marker && <Circle cx={marker.x} cy={marker.y} r={3.5} fill={theme.accent} stroke={theme.card} />}
        </Svg>}
      </View>
      <View style={[styles.axis, { paddingLeft: plot.left, paddingRight: RIGHT }]}>
        <Text style={[styles.caption, { color: theme.mutedText }]}>0:00</Text>
        {plot.end > 0 && <Text style={[styles.caption, { color: theme.mutedText }]}>{fmtClock(plot.end)}</Text>}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  chart: { marginTop: 12 },
  axis: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 },
  label: { flexShrink: 1, fontSize: 13, fontWeight: '600' },
  caption: { fontSize: 11, fontVariant: ['tabular-nums'] },
});
