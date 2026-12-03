/**
 * Bar chart (F6.3 stats). Built to the data-viz rules: thin bars (≤ 24 px) with 4 px rounded tops on a square baseline, a 2 px
 * gap between stacked segments, hairline recessive grid, text in text colours (the colour sits on the mark, never the words),
 * a legend whenever there are two or more series, and a table view so nothing depends on seeing colour or the picture.
 * Tap a bar to read its exact value; the newest bar is selected to begin with.
 */
import { useMemo, useState } from 'react';
import { View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, Line, Path, Rect, Text as SvgText } from 'react-native-svg';
import { useTheme } from '@/design/theme';
import { AppText, Button } from '@/design/components';

export type BarDatum = { key: string; label: string; /** short text under the bar; defaults to the label */ axis?: string; segments: number[] };
export type BarSeries = { name: string; color: string };

const PAD = { l: 36, r: 8, t: 14, b: 22 };
const CHAR_W = 6.6; // average width of an 11 px axis digit
const MAX_BAR = 24;
const GAP = 2;
const RADIUS = 4;

/** A round-numbered top for the axis: 0 / 0.5x / x. */
export function niceMax(v: number): number {
  if (v <= 0) return 1;
  const pow = 10 ** Math.floor(Math.log10(v));
  const f = v / pow;
  const nice = f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10;
  return nice * pow;
}

/** Path for a bar whose TOP corners are rounded and bottom corners square. */
export function topRounded(x: number, y: number, w: number, h: number, r: number): string {
  const rr = Math.min(r, w / 2, h);
  return `M${x},${y + h} L${x},${y + rr} Q${x},${y} ${x + rr},${y} L${x + w - rr},${y} Q${x + w},${y} ${x + w},${y + rr} L${x + w},${y + h} Z`;
}

export function BarChart({
  data, series, format, valueName, testID, height = 170, labelEvery = 3, tableLabel, chartLabel,
}: {
  data: BarDatum[];
  series: BarSeries[];
  /** how a value is written on the axis and in the readout (e.g. "85 km") */
  format: (n: number) => string;
  valueName: string;
  testID?: string;
  height?: number;
  /** show an x label on every Nth bar */
  labelEvery?: number;
  tableLabel: { show: string; hide: string };
  chartLabel: string;
}) {
  const { colors: c, space } = useTheme();
  const [width, setWidth] = useState(320);
  const [selected, setSelected] = useState(data.length - 1);
  const [table, setTable] = useState(false);
  const sel = Math.min(selected, data.length - 1);

  const totals = data.map((d) => d.segments.reduce((a, b) => a + b, 0));
  const top = niceMax(Math.max(...totals, 0));
  // the left margin grows to fit the widest axis label, so no label is ever clipped
  const padL = Math.max(PAD.l, Math.ceil([0, top / 2, top].map((v) => format(v).length).reduce((a, b) => Math.max(a, b), 0) * CHAR_W) + 12);
  const plotW = Math.max(40, width - padL - PAD.r);
  const plotH = height - PAD.t - PAD.b;
  const slot = plotW / Math.max(1, data.length);
  const barW = Math.min(MAX_BAR, slot * 0.62);
  const y = (v: number) => PAD.t + plotH - (v / top) * plotH;

  const marks = useMemo(
    () =>
      data.map((d, i) => {
        const x = padL + slot * i + (slot - barW) / 2;
        let acc = 0;
        const segs = d.segments.map((v, s) => {
          const y0 = y(acc);
          acc += v;
          const y1 = y(acc);
          return { v, s, y: y1, h: Math.max(0, y0 - y1), last: false };
        });
        // the top-most non-empty segment carries the rounded end
        for (let s = segs.length - 1; s >= 0; s--) if (segs[s]!.v > 0) { segs[s]!.last = true; break; }
        return { x, segs };
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data, slot, barW, top, plotH, padL],
  );

  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);
  const picked = data[sel];

  return (
    <View testID={testID} style={{ gap: space[2] }}>
      {series.length > 1 && (
        <View style={{ flexDirection: 'row', gap: space[4], flexWrap: 'wrap' }} accessibilityRole="list">
          {series.map((s) => (
            <View key={s.name} accessibilityRole="listitem" style={{ flexDirection: 'row', alignItems: 'center', gap: space[1] }}>
              <View accessible={false} style={{ width: 10, height: 10, borderRadius: 2, backgroundColor: s.color }} />
              <AppText variant="caption" tone="text2">{s.name}</AppText>
            </View>
          ))}
        </View>
      )}
      <AppText variant="label" testID={`${testID}-readout`} accessibilityLiveRegion="polite">
        {picked ? `${picked.label}: ${series.length > 1 ? picked.segments.map((v, i) => `${series[i]!.name} ${format(v)}`).join(' · ') : format(totals[sel]!)}` : ''}
      </AppText>

      {!table ? (
        <View onLayout={onLayout} accessible accessibilityRole="image" accessibilityLabel={`${chartLabel}. ${valueName}`} testID={`${testID}-chart`}>
          <Svg width="100%" height={height}>
            {[0, top / 2, top].map((tick) => (
              <Line key={tick} x1={padL} x2={width - PAD.r} y1={y(tick)} y2={y(tick)} stroke={tick === 0 ? c.borderStrong : c.border} strokeWidth={1} />
            ))}
            {[0, top / 2, top].map((tick) => (
              <SvgText key={`t${tick}`} x={padL - 6} y={y(tick) + 4} fontSize={11} fill={c.text2} textAnchor="end">{format(tick)}</SvgText>
            ))}
            {marks.map((m, i) =>
              m.segs.map((sg) =>
                sg.h > 0 ? (
                  sg.last ? (
                    <Path key={`${i}-${sg.s}`} d={topRounded(m.x, sg.y, barW, sg.h - (sg.s > 0 ? GAP : 0), RADIUS)} fill={series[sg.s]!.color} fillOpacity={i === sel ? 1 : 0.65} />
                  ) : (
                    <Rect key={`${i}-${sg.s}`} x={m.x} y={sg.y + GAP} width={barW} height={Math.max(0, sg.h - GAP)} fill={series[sg.s]!.color} fillOpacity={i === sel ? 1 : 0.65} />
                  )
                ) : null,
              ),
            )}
            {marks[sel] && totals[sel]! > 0 && <Circle cx={marks[sel]!.x + barW / 2} cy={y(totals[sel]!) - 7} r={4} fill={c.text1} />}
            {data.map((d, i) =>
              i % labelEvery === 0 || i === data.length - 1 ? (
                <SvgText key={`x${d.key}`} x={padL + slot * i + slot / 2} y={height - 6} fontSize={11} fill={i === sel ? c.text1 : c.text2} textAnchor="middle">{d.axis ?? d.label}</SvgText>
              ) : null,
            )}
            {data.map((d, i) => (
              <Rect key={`hit${d.key}`} testID={`${testID}-bar-${i}`} x={padL + slot * i} y={0} width={slot} height={height} fill="transparent" onPress={() => setSelected(i)} />
            ))}
          </Svg>
        </View>
      ) : (
        <View testID={`${testID}-table`} accessibilityRole="list" style={{ gap: space[1] }}>
          {data.map((d) => (
            <AppText key={d.key} variant="body" accessibilityRole="listitem">{`${d.label}: ${series.length > 1 ? d.segments.map((v, i) => `${series[i]!.name} ${format(v)}`).join(' · ') : format(d.segments[0] ?? 0)}`}</AppText>
          ))}
        </View>
      )}
      <Button testID={`${testID}-toggle`} label={table ? tableLabel.hide : tableLabel.show} variant="ghost" onPress={() => setTable((v) => !v)} />
    </View>
  );
}
