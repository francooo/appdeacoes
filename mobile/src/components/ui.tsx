import { useState, type ReactNode } from "react";
import { Pressable, View, type StyleProp, type ViewStyle } from "react-native";
import { scoreTone, type Tone, type TradingStatus } from "@/lib/shared";
import { alpha, radius, usePalette } from "@/theme";
import { Candles, ChevronDown } from "./icons";
import { T, type ColorKey } from "./text";

/** Peças de UI do design system, equivalentes às de web/src/components/ui.tsx. */

export function useTone(tone: Tone) {
  const p = usePalette();
  const t = p.tone[tone];
  return { bg: alpha(t.bg, 0.16), fg: t.fg };
}

export function Card({
  title,
  aside,
  style,
  padded = true,
  children,
}: {
  title?: string;
  aside?: ReactNode;
  style?: StyleProp<ViewStyle>;
  padded?: boolean;
  children: ReactNode;
}) {
  const p = usePalette();
  return (
    <View
      style={[
        { borderWidth: 1, borderColor: p.line, borderRadius: radius.card, backgroundColor: p.surface, overflow: "hidden" },
        padded && { padding: 16 },
        style,
      ]}
    >
      {(title || aside) && (
        <View
          style={{
            flexDirection: "row",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 8,
            marginBottom: 12,
            paddingHorizontal: padded ? 0 : 16,
            paddingTop: padded ? 0 : 14,
          }}
        >
          {title && <T size={14} w={600}>{title}</T>}
          {aside}
        </View>
      )}
      {children}
    </View>
  );
}

export function Pill({ tone, size = "default", children }: { tone: Tone; size?: "sm" | "default" | "md"; children: ReactNode }) {
  const t = useTone(tone);
  const pad =
    size === "md"
      ? { paddingVertical: 4, paddingHorizontal: 14 }
      : size === "sm"
        ? { paddingVertical: 2, paddingHorizontal: 10 }
        : { paddingVertical: 3, paddingHorizontal: 12 };
  return (
    <View style={[{ borderRadius: 999, backgroundColor: t.bg, alignSelf: "flex-start" }, pad]}>
      <T size={size === "md" ? 13 : 12} w={600} color={t.fg} numberOfLines={1}>
        {children}
      </T>
    </View>
  );
}

export function Chip({ label, value }: { label: ReactNode; value?: ReactNode }) {
  const p = usePalette();
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 4,
        backgroundColor: p.surface2,
        borderRadius: radius.chip,
        paddingVertical: 3,
        paddingHorizontal: 8,
      }}
    >
      {typeof label === "string" ? <T size={11} color="muted">{label}</T> : label}
      {value !== undefined && (typeof value === "string" ? <T size={11} mono>{value}</T> : value)}
    </View>
  );
}

export function Tag({ children }: { children: string }) {
  const p = usePalette();
  return (
    <View style={{ backgroundColor: p.surface2, borderRadius: radius.chip, paddingVertical: 3, paddingHorizontal: 8, alignSelf: "flex-start" }}>
      <T size={11} w={500} color="muted">{children}</T>
    </View>
  );
}

export function Kpi({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  const p = usePalette();
  return (
    <View style={{ flex: 1, borderWidth: 1, borderColor: p.line, borderRadius: radius.card, backgroundColor: p.surface, padding: 14 }}>
      <T size={12} color="muted">{label}</T>
      <View style={{ marginTop: 6, flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>{children}</View>
      {hint ? <T size={12} color="muted" style={{ marginTop: 2 }}>{hint}</T> : null}
    </View>
  );
}

export function KpiValue({ children, color }: { children: ReactNode; color?: ColorKey | string }) {
  return (
    <T mono size={24} w={600} color={color} lh={1.2}>
      {children}
    </T>
  );
}

/** Linha com itens de mesma largura (grades de 2, 3 ou 4 colunas). */
export function Row({ children, gap = 10 }: { children: ReactNode; gap?: number }) {
  return <View style={{ flexDirection: "row", gap }}>{children}</View>;
}

export function Level({ label, value, pct, pctColor }: { label: ReactNode; value: string; pct?: string; pctColor?: ColorKey }) {
  const p = usePalette();
  return (
    <View style={{ borderWidth: 1, borderColor: p.line, borderRadius: radius.level, paddingVertical: 10, paddingHorizontal: 10, flex: 1, minWidth: 0 }}>
      {typeof label === "string" ? <T size={11} color="muted" numberOfLines={1}>{label}</T> : label}
      <T mono size={14} w={600} numberOfLines={1} adjustsFontSizeToFit style={{ marginTop: 2 }}>
        {value}
      </T>
      {pct ? <T mono size={11} color={pctColor}>{pct}</T> : null}
    </View>
  );
}

/** Selo da nota usado em listas. */
export function ScoreChip({ score }: { score: number | null }) {
  const t = useTone(scoreTone(score).tone);
  if (score == null) return <T color="muted">—</T>;
  return (
    <View style={{ minWidth: 32, borderRadius: radius.chip, paddingVertical: 2, paddingHorizontal: 6, backgroundColor: t.bg, alignItems: "center" }}>
      <T mono w={700} size={13} color={t.fg}>{score}</T>
    </View>
  );
}

/** Selo da nota (0–100) com rótulo opcional da faixa. */
export function ScoreBadge({
  score,
  large = false,
  showLabel = false,
  caption,
}: {
  score: number | null;
  large?: boolean;
  showLabel?: boolean;
  caption?: string;
}) {
  const { label, tone } = scoreTone(score);
  const t = useTone(tone);
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: large ? 12 : 10 }}>
      <View
        style={{
          width: large ? 64 : 40,
          height: large ? 56 : 32,
          borderRadius: large ? radius.badgeLg : radius.badge,
          backgroundColor: t.bg,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <T mono w={700} size={large ? 26 : 15} color={t.fg}>{score ?? "—"}</T>
      </View>
      {(showLabel || caption) && (
        <View>
          {showLabel && <T size={large ? 14 : 13} w={large ? 600 : 500} color={t.fg}>{label}</T>}
          {caption && <T size={12} color="muted">{caption}</T>}
        </View>
      )}
    </View>
  );
}

export function EmptyState({ title, children }: { title: string; children?: string }) {
  const p = usePalette();
  return (
    <Card style={{ paddingVertical: 40 }}>
      <View style={{ alignItems: "center", gap: 8 }}>
        <View style={{ opacity: 0.5 }}>
          <Candles size={28} color={p.muted} />
        </View>
        <T w={600}>{title}</T>
        {children && <T size={13} color="muted" style={{ textAlign: "center" }}>{children}</T>}
      </View>
    </Card>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const p = usePalette();
  return (
    <Card style={{ paddingVertical: 32 }}>
      <View style={{ alignItems: "center", gap: 10 }}>
        <T w={600}>Não foi possível carregar</T>
        <T size={13} color="muted" style={{ textAlign: "center" }}>{message}</T>
        {onRetry && (
          <Pressable
            onPress={onRetry}
            accessibilityRole="button"
            style={{ borderWidth: 1, borderColor: p.line, borderRadius: radius.nav, paddingVertical: 8, paddingHorizontal: 14 }}
          >
            <T size={13} w={500}>Tentar de novo</T>
          </Pressable>
        )}
      </View>
    </Card>
  );
}

export function Disclaimer({ children }: { children: string }) {
  return (
    <T size={12} color="muted" lh={1.6} style={{ textAlign: "center", marginTop: 4 }}>
      {children}
    </T>
  );
}

export function PageTitle({ title, subtitle }: { title: string; subtitle?: ReactNode }) {
  return (
    <View>
      <T size={26} w={600} lh={1.2} style={{ letterSpacing: -0.5 }} accessibilityRole="header">
        {title}
      </T>
      {subtitle ? (
        <View style={{ marginTop: 6 }}>{typeof subtitle === "string" ? <T size={13} color="muted">{subtitle}</T> : subtitle}</View>
      ) : null}
    </View>
  );
}

/** Rótulo pequeno + texto (some se o texto estiver vazio). */
export function Field({ label, text }: { label: string; text: string }) {
  if (!text) return null;
  return (
    <View>
      <T size={12} color="muted">{label}</T>
      <T size={13} lh={1.5}>{text}</T>
    </View>
  );
}

export function Divider({ style }: { style?: StyleProp<ViewStyle> }) {
  const p = usePalette();
  return <View style={[{ height: 1, backgroundColor: p.line }, style]} />;
}

/** Lista com marcadores. */
export function Bullets({ items, color }: { items: string[]; color?: string }) {
  const p = usePalette();
  return (
    <View style={{ gap: 6 }}>
      {items.map((i) => (
        <View key={i} style={{ flexDirection: "row", gap: 8 }}>
          <View style={{ marginTop: 6, width: 7, height: 7, borderRadius: 4, backgroundColor: color ?? p.muted }} />
          <T size={13} lh={1.45} style={{ flex: 1 }}>{i}</T>
        </View>
      ))}
    </View>
  );
}

/** Seção que abre e fecha (equivale ao <details> da web). */
export function Collapsible({ title, children, bordered = true }: { title: string; children: ReactNode; bordered?: boolean }) {
  const p = usePalette();
  const [open, setOpen] = useState(false);
  const body = (
    <>
      <Pressable
        onPress={() => setOpen((o) => !o)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        hitSlop={8}
        style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 4 }}
      >
        <T size={bordered ? 14 : 13} w={600}>{title}</T>
        <View style={{ transform: [{ rotate: open ? "180deg" : "0deg" }] }}>
          <ChevronDown size={16} color={p.muted} />
        </View>
      </Pressable>
      {open && <View style={{ marginTop: 12, gap: 14 }}>{children}</View>}
    </>
  );
  return bordered ? <Card style={{ paddingVertical: 12 }}>{body}</Card> : <View>{body}</View>;
}

/** Bolinha + texto do status do pregão (label "" mostra só a bolinha). */
export function StatusDot({ status, label, size = 13 }: { status: TradingStatus; label?: string; size?: number }) {
  const p = usePalette();
  return (
    <View
      style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
      accessible
      accessibilityLabel={label ?? status.label}
    >
      <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: status.open ? p.pos : p.amb }} />
      {label !== "" && <T size={size} color="muted">{label ?? status.label}</T>}
    </View>
  );
}

/**
 * Barra de risco × potencial: vermelho proporcional à queda até o stop e verde
 * proporcional à alta até o alvo, com a relação risco/retorno.
 */
export function RiskRewardBar({ riskPct, rewardPct }: { riskPct: number | null; rewardPct: number | null }) {
  const p = usePalette();
  if (riskPct == null || rewardPct == null || riskPct >= 0 || rewardPct <= 0) return null;
  const risk = Math.abs(riskPct);
  const fmt = (v: number) => v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return (
    <View style={{ gap: 6 }} accessible accessibilityLabel={`Risco de ${fmt(risk)}% e potencial de ${fmt(rewardPct)}%`}>
      <View style={{ flexDirection: "row", height: 6, gap: 2, borderRadius: 999, overflow: "hidden" }}>
        <View style={{ flex: risk, backgroundColor: p.neg }} />
        <View style={{ flex: rewardPct, backgroundColor: p.pos }} />
      </View>
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <T size={12} color="muted">
          Risco <T size={12} mono color="neg">−{fmt(risk)}%</T>
        </T>
        <T size={12} color="muted">
          Potencial <T size={12} mono color="pos">+{fmt(rewardPct)}%</T>
        </T>
      </View>
      <T size={12} color="muted">
        Relação risco/retorno de <T size={12} mono>1 : {fmt(rewardPct / risk)}</T>
      </T>
    </View>
  );
}
