/**
 * Strava-inspired 12-week trend line + area + node chart (F6.3).
 * Clean horizontal hairline gridlines, right vertical Y-axis, uppercase month ticks,
 * glowing active node, tap-to-inspect week pills, and accessible table view fallback.
 */
import { useMemo, useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, Defs, Line, LinearGradient, Path, Polyline, Rect, Stop, Text as SvgText } from 'react-native-svg';
import { useTheme } from '@/design/theme';
import { AppText, Icon, PressableX } from '@/design/components';
import { niceMax, type BarDatum, type BarSeries } from './BarChart';

const PAD = { l: 10, r: 44, t: 14, b: 22 };
const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'] as const;

function monthTick(key: string): string {
  const parts = key.split('-');
  const m = Number(parts[1]);
  if (!Number.isFinite(m) || m < 1 || m > 12) return key.slice(0, 3).toUpperCase();
  return MONTHS[m - 1]!;
}

export function WeeklyTrendChart({
  data,
  series,
  format,
  valueName,
  testID,
  height = 166,
  tableLabel,
  chartLabel,
}: {
  data: BarDatum[];
  series: BarSeries[];
  format: (n: number) => string;
  valueName: string;
  testID?: string;
  height?: number;
  tableLabel: { show: string; hide: string };
  chartLabel: string;
}) {
  const { colors: c, radius, space } = useTheme();
  const [width, setWidth] = useState(310);
  const [selected, setSelected] = useState(Math.max(0, data.length - 1));
  const [table, setTable] = useState(false);

  const sel = Math.min(selected, Math.max(0, data.length - 1));
  const totals = useMemo(() => data.map((d) => d.segments.reduce((a, b) => a + b, 0)), [data]);
  const maxVal = Math.max(...totals, 0);
  // Match Strava's clean 0 / 3 km / 6 km gridlines even before the rider's first activity.
  const top = maxVal <= 0 ? (format(6).toLowerCase().includes('km') ? 6 : 4) : niceMax(maxVal);
  const accent = series[0]?.color ?? c.chart1;

  const axisLabels = useMemo(() => [0, top / 2, top], [top]);
  const padR = useMemo(
    () => Math.max(PAD.r, Math.ceil(axisLabels.map((v) => format(v).length).reduce((a, b) => Math.max(a, b), 0) * 6.4) + 12),
    [axisLabels, format],
  );
  const plotW = Math.max(40, width - PAD.l - padR);
  const plotH = height - PAD.t - PAD.b;
  const stepX = data.length > 1 ? plotW / (data.length - 1) : plotW;

  const points = useMemo(
    () =>
      data.map((_, i) => {
        const x = data.length > 1 ? PAD.l + stepX * i : PAD.l + plotW / 2;
        const v = totals[i] ?? 0;
        const y = PAD.t + plotH - (v / top) * plotH;
        return { x, y, v };
      }),
    [data, stepX, plotW, plotH, top, totals],
  );

  const linePoints = points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const areaPath = useMemo(() => {
    if (points.length === 0) return '';
    const baseY = PAD.t + plotH;
    const first = points[0]!;
    const last = points[points.length - 1]!;
    const segs = points.map((p) => `L${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
    return `M${first.x.toFixed(1)},${baseY} ${segs} L${last.x.toFixed(1)},${baseY} Z`;
  }, [points, plotH]);

  // Unique month labels spaced across the 12 weeks (e.g. OCT · NOV · DEC)
  const monthLabels = useMemo(() => {
    const seen = new Set<string>();
    const out: { x: number; text: string }[] = [];
    data.forEach((d, i) => {
      const m = monthTick(d.key);
      if (!seen.has(m)) {
        seen.add(m);
        out.push({ x: points[i]?.x ?? PAD.l, text: m });
      }
    });
    return out;
  }, [data, points]);

  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);
  const picked = data[sel];
  const rightAxisX = width - padR + 2;

  return (
    <View testID={testID} style={{ gap: space[2] }}>
      <View style={styles.topMetaRow}>
        <View
          style={[
            styles.readoutPill,
            { backgroundColor: c.surface2, borderColor: c.border, borderRadius: radius.pill, paddingHorizontal: space[3], paddingVertical: 4 },
          ]}
        >
          <View style={[styles.dot, { backgroundColor: accent }]} />
          <AppText variant="caption" tone="text1" testID={`${testID}-readout`} accessibilityLiveRegion="polite" style={styles.tabular}>
            {picked ? `${picked.label}: ${format(totals[sel] ?? 0)}` : ''}
          </AppText>
        </View>
        <PressableX
          testID={`${testID}-toggle`}
          accessibilityRole="button"
          accessibilityLabel={table ? tableLabel.hide : tableLabel.show}
          onPress={() => setTable((v) => !v)}
          style={({ pressed }) => [
            styles.tableBtn,
            { opacity: pressed ? 0.7 : 1, paddingHorizontal: space[2], paddingVertical: 6, borderRadius: radius.sm },
          ]}
        >
          <Icon name={table ? 'route' : 'info'} size={14} color={c.text3} />
          <AppText variant="caption" tone="text3">
            {table ? tableLabel.hide : tableLabel.show}
          </AppText>
        </PressableX>
      </View>

      {!table ? (
        <View onLayout={onLayout} accessible accessibilityRole="image" accessibilityLabel={`${chartLabel}. ${valueName}`} testID={`${testID}-chart`}>
          <Svg width="100%" height={height}>
            <Defs>
              <LinearGradient id="domTrendGrad" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0%" stopColor={accent} stopOpacity={0.28} />
                <Stop offset="100%" stopColor={accent} stopOpacity={0} />
              </LinearGradient>
            </Defs>

            {axisLabels.map((tick) => {
              const ty = PAD.t + plotH - (tick / top) * plotH;
              return (
                <Line
                  key={tick}
                  x1={PAD.l}
                  x2={rightAxisX}
                  y1={ty}
                  y2={ty}
                  stroke={tick === 0 ? c.borderStrong : c.border}
                  strokeWidth={tick === 0 ? 1.2 : 1}
                />
              );
            })}

            <Line x1={rightAxisX} x2={rightAxisX} y1={PAD.t} y2={PAD.t + plotH} stroke={c.borderStrong} strokeWidth={1.5} />

            {axisLabels.map((tick) => {
              const ty = PAD.t + plotH - (tick / top) * plotH;
              return (
                <SvgText key={`y-${tick}`} x={rightAxisX + 6} y={ty + 4} fontSize={10} fill={c.text2} textAnchor="start">
                  {format(tick)}
                </SvgText>
              );
            })}

            {areaPath ? <Path d={areaPath} fill="url(#domTrendGrad)" /> : null}
            {points.length > 1 ? (
              <Polyline points={linePoints} fill="none" stroke={accent} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />
            ) : null}

            {points.map((p, i) => {
              const isSel = i === sel;
              return (
                <Circle
                  key={`node-${i}`}
                  cx={p.x}
                  cy={p.y}
                  r={isSel ? 5 : 3.5}
                  fill={isSel ? accent : c.surface}
                  stroke={accent}
                  strokeWidth={isSel ? 2.5 : 2}
                />
              );
            })}

            {points[sel] ? (
              <Circle cx={points[sel]!.x} cy={points[sel]!.y} r={9} fill={accent} fillOpacity={0.2} />
            ) : null}

            {monthLabels.map((m) => (
              <SvgText key={m.text} x={m.x} y={height - 4} fontSize={10} fontWeight="600" fill={c.text2} textAnchor="start">
                {m.text}
              </SvgText>
            ))}

            {/* Invisible accessible tap zones */}
            {points.map((p, i) => {
              const hitW = Math.max(20, stepX);
              return (
                <Rect
                  key={`hit-${i}`}
                  x={p.x - hitW / 2}
                  y={PAD.t}
                  width={hitW}
                  height={plotH}
                  fill="transparent"
                  testID={`${testID}-bar-${i}`}
                  onPress={() => setSelected(i)}
                />
              );
            })}
          </Svg>
        </View>
      ) : (
        <View testID={`${testID}-table`} style={[styles.tableBox, { borderColor: c.border, borderRadius: radius.md, padding: space[3], gap: space[1] }]}>
          {data.map((d, i) => (
            <View key={d.key} style={styles.tableRow}>
              <AppText variant="caption" tone="text2">{d.label}</AppText>
              <AppText variant="caption" tone="text1" style={styles.tabular}>{format(totals[i] ?? 0)}</AppText>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  topMetaRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  readoutPill: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  tableBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 36 },
  tabular: { fontVariant: ['tabular-nums'] },
  tableBox: { borderWidth: 1 },
  tableRow: { flexDirection: 'row', justifyContent: 'space-between' },
});
