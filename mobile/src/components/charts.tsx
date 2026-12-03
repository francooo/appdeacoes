import { useState } from "react";
import { View, type LayoutChangeEvent } from "react-native";
import Svg, { Circle, Line, Path, Polyline, Text as SvgText } from "react-native-svg";
import { fmtIsoDay, fmtPrice, type DailyBar } from "@/lib/shared";
import { fonts, usePalette } from "@/theme";
import { T } from "./text";

/** Largura disponível medida no layout (gráficos desenham em pixels). */
function useWidth() {
  const [width, setWidth] = useState(0);
  const onLayout = (e: LayoutChangeEvent) => setWidth(Math.round(e.nativeEvent.layout.width));
  return { width, onLayout };
}

/** Minigráfico: verde se o período subiu, vermelho se caiu; área com 10% de opacidade. */
export function Sparkline({ values, height = 40, area = true }: { values: number[]; height?: number; area?: boolean }) {
  const p = usePalette();
  const { width, onLayout } = useWidth();
  if (values.length < 2) return <View style={{ height }} />;

  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pts = values.map((v, i) => [(i / (values.length - 1)) * width, height - 3 - ((v - min) / span) * (height - 6)]);
  const line = pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const color = values[values.length - 1] >= values[0] ? p.pos : p.neg;

  return (
    <View style={{ height }} onLayout={onLayout} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {width > 0 && (
        <Svg width={width} height={height}>
          {area && <Path d={`M0,${height} L${line.split(" ").join(" L")} L${width},${height} Z`} fill={color} fillOpacity={0.1} />}
          <Polyline points={line} fill="none" stroke={color} strokeWidth={1.6} strokeLinejoin="round" />
        </Svg>
      )}
    </View>
  );
}

export type ChartLevels = { target?: number | null; entry?: number | null; stop?: number | null };

const H = 220;
const TOP = 10;
const BOT = 192;
const LABEL_W = 88; // espaço à direita para os rótulos dos níveis

/** Legenda do gráfico de preço. */
export function ChartLegend() {
  const p = usePalette();
  const items = [
    { label: "Fechamento", color: p.chartClose },
    { label: "MM5", color: p.chartMa5 },
    { label: "MM20", color: p.chartMa20 },
  ];
  return (
    <View style={{ flexDirection: "row", gap: 12 }}>
      {items.map((s) => (
        <View key={s.label} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <View style={{ width: 14, height: 2, borderRadius: 1, backgroundColor: s.color }} />
          <T size={12} color="muted">{s.label}</T>
        </View>
      ))}
    </View>
  );
}

/** Gráfico de preço com MM5, MM20 e as linhas de alvo, compra e stop (como na web). */
export function PriceChart({ bars, levels = {} }: { bars: DailyBar[]; levels?: ChartLevels }) {
  const p = usePalette();
  const { width, onLayout } = useWidth();

  const series = [
    { key: "ma20" as const, color: p.chartMa20, width: 1.5 },
    { key: "ma5" as const, color: p.chartMa5, width: 1.5 },
    { key: "close" as const, color: p.chartClose, width: 2.2 },
  ];
  const values = bars.flatMap((b) => series.map((s) => b[s.key]).filter((v): v is number => typeof v === "number"));
  if (bars.length < 2 || values.length === 0) {
    return <T size={13} color="muted">Sem histórico de cotações suficiente.</T>;
  }

  const defs = [
    { key: "target" as const, label: "Alvo", color: p.pos },
    { key: "entry" as const, label: "Compra", color: p.muted },
    { key: "stop" as const, label: "Stop", color: p.neg },
  ];
  const lines = defs.flatMap((l) => {
    const v = levels[l.key];
    return typeof v === "number" && Number.isFinite(v) ? [{ ...l, value: v }] : [];
  });
  const all = [...values, ...lines.map((l) => l.value)];
  const lo = Math.min(...all) * 0.995;
  const hi = Math.max(...all) * 1.005;
  const plotW = Math.max(0, width - LABEL_W);
  const x = (i: number) => (i / (bars.length - 1)) * plotW;
  const y = (v: number) => TOP + (1 - (v - lo) / (hi - lo)) * (BOT - TOP);
  const points = (key: (typeof series)[number]["key"]) =>
    bars
      .map((b, i) => (typeof b[key] === "number" ? `${x(i).toFixed(1)},${y(b[key] as number).toFixed(1)}` : null))
      .filter(Boolean)
      .join(" ");

  // Rótulos dos níveis sem sobreposição: afasta os que ficam a menos de 14 px.
  const labelY = new Map<string, number>();
  let lastY = -Infinity;
  for (const l of [...lines].sort((a, b) => y(a.value) - y(b.value))) {
    const ly = Math.max(y(l.value), lastY + 14);
    labelY.set(l.key, ly);
    lastY = ly;
  }

  const last = bars[bars.length - 1];
  const lastClose = typeof last.close === "number" ? last.close : null;
  const mono = fonts.mono[400];
  const grid = [hi / 1.005, (hi / 1.005 + lo / 0.995) / 2, lo / 0.995];

  return (
    <View
      style={{ height: H }}
      onLayout={onLayout}
      accessible
      accessibilityLabel={`Gráfico de preço de ${fmtIsoDay(bars[0].date)} a ${fmtIsoDay(last.date)}${
        lines.length ? `, com ${lines.map((l) => `${l.label.toLowerCase()} em ${fmtPrice(l.value)}`).join(", ")}` : ""
      }`}
    >
      {width > 0 && (
        <Svg width={width} height={H}>
          {lines.length === 0 &&
            grid.map((t) => (
              <Line key={t} x1={0} x2={plotW} y1={y(t)} y2={y(t)} stroke={p.line} strokeDasharray="4 4" />
            ))}
          {lines.length === 0 &&
            grid.map((t) => (
              <SvgText key={`t${t}`} x={width} y={y(t) + 4} textAnchor="end" fontSize={11} fontFamily={mono} fill={p.muted}>
                {fmtPrice(t)}
              </SvgText>
            ))}
          {lines.map((l) => (
            <Line key={l.key} x1={0} x2={plotW} y1={y(l.value)} y2={y(l.value)} stroke={l.color} strokeOpacity={0.6} strokeDasharray="4 4" />
          ))}
          {lines.map((l) => (
            <SvgText key={`l${l.key}`} x={width} y={(labelY.get(l.key) ?? 0) + 4} textAnchor="end" fontSize={11} fontFamily={mono} fill={l.color}>
              {`${l.label} ${fmtPrice(l.value)}`}
            </SvgText>
          ))}
          {series.map((s) => (
            <Polyline
              key={s.key}
              points={points(s.key)}
              fill="none"
              stroke={s.color}
              strokeWidth={s.width}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          ))}
          {lastClose != null && (
            <Circle cx={x(bars.length - 1)} cy={y(lastClose)} r={4} fill={p.surface} stroke={p.chartClose} strokeWidth={2} />
          )}
          <SvgText x={0} y={H - 4} fontSize={11} fontFamily={mono} fill={p.muted}>
            {fmtIsoDay(bars[0].date)}
          </SvgText>
          <SvgText x={plotW} y={H - 4} textAnchor="end" fontSize={11} fontFamily={mono} fill={p.muted}>
            {fmtIsoDay(last.date)}
          </SvgText>
        </Svg>
      )}
    </View>
  );
}

/**
 * Faixa de preço: trilho de 6 px, trecho percorrido em chart-track e marcador
 * na posição do preço atual, com mínimo e máximo embaixo.
 */
export function RangeBar({
  label,
  low,
  high,
  value,
  aside,
}: {
  label: string;
  low: number | null;
  high: number | null;
  value: number | null;
  aside?: string;
}) {
  const p = usePalette();
  if (low == null || high == null || value == null || high <= low) return null;
  const pct = Math.min(100, Math.max(0, ((value - low) / (high - low)) * 100));
  return (
    <View accessible accessibilityLabel={`${label}: de ${fmtPrice(low)} a ${fmtPrice(high)}, atual ${fmtPrice(value)}`}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 8 }}>
        <T size={12} color="muted">{label}</T>
        {aside ? <T size={12} mono color="muted">{aside}</T> : null}
      </View>
      <View style={{ height: 6, borderRadius: 999, backgroundColor: p.surface2 }}>
        <View style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: `${pct}%`, borderRadius: 999, backgroundColor: p.chartTrack }} />
        <View style={{ position: "absolute", top: -4, height: 14, width: 3, borderRadius: 2, backgroundColor: p.foreground, left: `${pct}%`, marginLeft: -1.5 }} />
      </View>
      <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 6 }}>
        <T size={12} mono>{fmtPrice(low)}</T>
        <T size={12} mono>{fmtPrice(high)}</T>
      </View>
    </View>
  );
}

/** Percentual da posição do preço dentro da faixa (0–100). */
export function rangePosition(low: number | null, high: number | null, value: number | null) {
  if (low == null || high == null || value == null || high <= low) return null;
  return Math.round(((value - low) / (high - low)) * 100);
}
