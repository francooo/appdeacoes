import { useState, type ReactNode } from "react";
import { Modal, Pressable, View } from "react-native";
import { fmtDayMonth, fmtPct, fmtQuote, posNegClass, type MarketQuote, type TradingStatus } from "@/lib/shared";
import { radius, usePalette } from "@/theme";
import { Sparkline } from "./charts";
import { Info } from "./icons";
import { T } from "./text";
import { Card, Divider, StatusDot } from "./ui";

/**
 * Painel de mercado: status do pregão, data do fechamento e Ibovespa, dólar e Brent
 * com minigráfico. Não aparece se ainda não há cotações no banco.
 */
export function MarketPanel({
  quotes,
  status,
  children,
  footnote,
}: {
  quotes: MarketQuote[];
  status: TradingStatus;
  children?: ReactNode;
  footnote?: string;
}) {
  if (!quotes.length && !children) return null;
  const date = quotes[0]?.date;
  return (
    <Card style={{ gap: 14 }}>
      {children}
      {children && quotes.length > 0 && <Divider />}
      {quotes.length > 0 && (
        <>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <StatusDot status={status} size={12} />
            {date && <T size={12} color="muted">Fechamento de {fmtDayMonth(date)}</T>}
          </View>
          <View style={{ flexDirection: "row", gap: 12 }}>
            {quotes.map((q) => (
              <View key={q.key} style={{ flex: 1, minWidth: 0 }}>
                <T size={12} color="muted">{q.label}</T>
                <T size={14} w={600} mono numberOfLines={1} adjustsFontSizeToFit style={{ marginTop: 2 }}>
                  {fmtQuote(q)}
                </T>
                <T size={12} mono color={posNegClass(q.changePct) || "muted"}>{fmtPct(q.changePct)}</T>
                <View style={{ marginTop: 6 }}>
                  <Sparkline values={q.series} height={26} area={false} />
                </View>
              </View>
            ))}
          </View>
        </>
      )}
      {footnote ? <T size={11} color="muted" lh={1.5}>{footnote}</T> : null}
    </Card>
  );
}

/**
 * Balão de explicação: no celular abre ao toque (na web, ao passar o mouse).
 * Mesmos textos do GLOSSARY da web.
 */
export function InfoTip({
  text,
  children,
  size = 11,
  color = "muted",
  plain = false,
}: {
  text: string;
  children: ReactNode;
  size?: number;
  color?: string;
  plain?: boolean;
}) {
  const p = usePalette();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        hitSlop={6}
        accessibilityRole="button"
        accessibilityHint="Mostra a explicação"
        style={{ flexDirection: "row", alignItems: "center", gap: 4, alignSelf: "flex-start" }}
      >
        {typeof children === "string" ? (
          <T size={size} color={color}>{children}</T>
        ) : (
          children
        )}
        {!plain && <Info size={size + 1} color={p.muted} strokeWidth={2} />}
      </Pressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)} statusBarTranslucent>
        <Pressable
          onPress={() => setOpen(false)}
          accessibilityLabel="Fechar explicação"
          style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.45)", justifyContent: "center", padding: 28 }}
        >
          <View style={{ backgroundColor: p.foreground, borderRadius: radius.nav, padding: 14 }}>
            {typeof children === "string" && (
              <T size={13} w={600} color={p.background} style={{ marginBottom: 4 }}>{children}</T>
            )}
            {text.split("\n").map((line) => (
              <T key={line} size={13} lh={1.5} color={p.background}>{line}</T>
            ))}
            <T size={12} color={p.background} style={{ opacity: 0.6, marginTop: 10 }}>Toque para fechar</T>
          </View>
        </Pressable>
      </Modal>
    </>
  );
}
