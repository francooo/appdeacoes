import { Linking, View } from "react-native";
import { ChartLegend, PriceChart, RangeBar, rangePosition } from "@/components/charts";
import { CvmDocList } from "@/components/cvm-docs";
import { InfoTip, MarketPanel } from "@/components/market";
import { T } from "@/components/text";
import { Bullets, Card, Disclaimer, Divider, Row, Tag } from "@/components/ui";
import { useCvmDocs } from "@/lib/queries";
import {
  companyFacts,
  fmtCompact,
  fmtDate,
  fmtDateTime,
  fmtPct,
  fmtPctAbs,
  fmtPrice,
  posNegClass,
  quotesNote,
  sheetCaveat,
  sheetIndicators,
  sheetPerformance,
  TICKER_TYPE_LABEL,
  tradingStatus,
  type MarketQuote,
  type SheetRow,
  type StockSheet,
} from "@/lib/shared";
import { radius, usePalette } from "@/theme";

const brl = (v: number | null) => {
  const s = fmtPrice(v);
  return s === "—" ? s : `R$ ${s}`;
};

/** Ficha de ação/fundo sem análise diária da IA (mesmos dados da web: Yahoo Finance). */
export function StockSheetDetail({ sheet: s, market }: { sheet: StockSheet; market: MarketQuote[] }) {
  const p = usePalette();
  const status = tradingStatus();
  const dayAbs = s.price != null && s.prevClose != null ? s.price - s.prevClose : null;
  const pos52 = rangePosition(s.low52, s.high52, s.price);
  const tags = [s.type ? TICKER_TYPE_LABEL[s.type] : null, s.summary?.setor || s.info?.sector].filter(Boolean) as string[];
  const indicators = sheetIndicators(s);
  const caveat = sheetCaveat(s);
  const facts = s.info ? companyFacts(s.info) : null;

  return (
    <>
      <View>
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", columnGap: 12, rowGap: 4 }}>
          <T mono size={32} w={600} style={{ letterSpacing: -0.6 }} accessibilityRole="header">{s.code}</T>
          {s.name ? <T size={16} color="muted">{s.name}</T> : null}
        </View>
        {tags.length > 0 && (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 10 }}>
            {tags.map((t) => (
              <Tag key={t}>{t}</Tag>
            ))}
          </View>
        )}
        <T size={12} color="muted" lh={1.5} style={{ marginTop: 8 }}>
          {`Este papel não está na análise diária da IA. A ficha mostra os dados públicos do Yahoo Finance${s.asOf ? ` de ${fmtDateTime(s.asOf)}` : ""}, sem nota nem recomendação.`}
        </T>
      </View>

      <MarketPanel
        quotes={market}
        status={status}
        footnote={market.length ? `${quotesNote(market)}${status.open ? "" : ` O pregão reabre ${status.reopens}.`}` : undefined}
      >
        <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 12 }}>
          <View>
            <T size={12} color="muted">Último preço</T>
            <T mono size={30} w={600} style={{ marginTop: 6 }}>{brl(s.price)}</T>
          </View>
          <View style={{ alignItems: "flex-end", gap: 6 }}>
            {s.change != null && (
              <T mono size={13} w={600} color={posNegClass(s.change) || undefined}>{fmtPct(s.change)}</T>
            )}
            {dayAbs != null && (
              <T mono size={12} color={posNegClass(dayAbs) || "muted"}>
                {`${dayAbs >= 0 ? "+" : "−"}R$ ${fmtPrice(Math.abs(dayAbs))} no dia`}
              </T>
            )}
          </View>
        </View>
        {(s.dayLow != null || s.low52 != null) && (
          <View style={{ gap: 16 }}>
            <RangeBar label="Faixa do dia" low={s.dayLow} high={s.dayHigh} value={s.price} aside={s.volume != null ? `Vol. ${fmtCompact(s.volume)}` : undefined} />
            <RangeBar label="Faixa de 52 semanas" low={s.low52} high={s.high52} value={s.price} aside={pos52 != null ? `${pos52}% da faixa` : undefined} />
          </View>
        )}
      </MarketPanel>

      <Card title={`Gráfico · ${s.bars.length} pregões`} aside={<ChartLegend />}>
        <PriceChart bars={s.bars} />
      </Card>

      <Card title="Desempenho">
        <Rows rows={sheetPerformance(s)} />
      </Card>

      <Card title="Indicadores · Yahoo Finance">
        {indicators.length > 1 ? (
          <Rows rows={indicators} />
        ) : (
          <T size={13} color="muted">O Yahoo Finance não trouxe indicadores fundamentalistas para este papel.</T>
        )}
        {caveat ? <T size={12} color="muted" lh={1.5} style={{ marginTop: 10 }}>{caveat}</T> : null}
      </Card>

      <Card title="Proventos" style={{ gap: 12 }}>
        <Row gap={8}>
          <Mini label="DY 12m" value={fmtPctAbs(s.dy12)} />
          <Mini label="Pago em 12m" value={brl(s.div12)} />
          <Mini label="Pagamentos" value={s.divFromEvents ? String(s.divCount12) : "—"} />
        </Row>
        {s.dividends.length ? (
          <View>
            {s.dividends.slice(0, 12).map((d, i) => (
              <View key={d.date}>
                {i > 0 && <Divider />}
                <View style={{ flexDirection: "row", justifyContent: "space-between", paddingVertical: 6 }}>
                  <T mono size={13} color="muted">{fmtDate(d.date)}</T>
                  <T mono size={13}>{brl(d.value)}</T>
                </View>
              </View>
            ))}
          </View>
        ) : (
          <T size={13} color="muted">
            {s.div12 != null
              ? "O Yahoo não trouxe as datas dos pagamentos; o total de 12 meses acima é o informado por ele."
              : "Sem proventos registrados no Yahoo nos últimos 2 anos."}
          </T>
        )}
        <T size={11} color="muted">Data-com e valor por ação/cota, como o Yahoo registra. Confira no RI ou no informe do fundo.</T>
      </Card>

      {s.summary || s.info?.description ? (
        <Card title="Sobre a empresa" style={{ gap: 10 }}>
          {s.summary ? (
            <>
              <T size={14} lh={1.6}>{s.summary.o_que_faz}</T>
              {s.summary.pontos.length > 0 && <Bullets items={s.summary.pontos} />}
            </>
          ) : (
            <>
              <T size={13} color="muted" lh={1.6}>{s.info?.description ?? ""}</T>
              <T size={11} color="muted">Descrição do Yahoo Finance, em inglês.</T>
            </>
          )}
          {facts ? <T size={12} color="muted">{facts}</T> : null}
          {s.info?.website ? (
            <T size={12} color="muted" style={{ textDecorationLine: "underline" }} onPress={() => void Linking.openURL(s.info?.website ?? "")}>
              Site da empresa
            </T>
          ) : null}
        </Card>
      ) : null}

      <SheetCvm code={s.code} />

      <View style={{ borderRadius: radius.input, borderWidth: 0, backgroundColor: p.background }}>
        <Disclaimer>
          Dados públicos do Yahoo Finance, com cerca de 15 minutos de atraso, podendo ter falhas ou lacunas. Não é recomendação de investimento.
        </Disclaimer>
      </View>
    </>
  );
}

function SheetCvm({ code }: { code: string }) {
  const q = useCvmDocs(code);
  if (!q.data) return null;
  return (
    <Card title="Comunicados à CVM · 6 meses">
      <CvmDocList docs={q.data.docs} />
    </Card>
  );
}

function Rows({ rows }: { rows: SheetRow[] }) {
  return (
    <View>
      {rows.map((r, i) => (
        <View key={r.label}>
          {i > 0 && <Divider />}
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 10, paddingVertical: 7 }}>
            {r.hint ? <InfoTip text={r.hint} size={13}>{r.label}</InfoTip> : <T size={13} color="muted">{r.label}</T>}
            <T size={13} mono color={r.cls || undefined}>{r.value}</T>
          </View>
        </View>
      ))}
    </View>
  );
}

function Mini({ label, value }: { label: string; value: string }) {
  const p = usePalette();
  return (
    <View style={{ flex: 1, borderWidth: 1, borderColor: p.line, borderRadius: radius.input, padding: 10 }}>
      <T size={11} color="muted">{label}</T>
      <T mono size={15} w={600} style={{ marginTop: 4 }}>{value}</T>
    </View>
  );
}
