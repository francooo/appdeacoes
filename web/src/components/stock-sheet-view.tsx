import Link from "next/link";
import { CvmDocList } from "@/components/cvm-docs";
import { ArrowLeft } from "@/components/icons";
import { InfoTip } from "@/components/info-tip";
import { MarketPanel, quotesNote } from "@/components/market-panel";
import { ChartLegend, PriceChart } from "@/components/price-chart";
import { RangeBar, rangePosition } from "@/components/range-bar";
import { Card, Disclaimer } from "@/components/ui";
import type { CvmDocument } from "@/lib/cvm";
import { companyFacts } from "@/lib/company";
import { fmtCompact, fmtDate, fmtDateTime, fmtPct, fmtPctAbs, fmtPrice, posNegClass } from "@/lib/format";
import type { TradingStatus } from "@/lib/market";
import { sheetCaveat, sheetIndicators, sheetPerformance, type SheetRow, type StockSheet } from "@/lib/stock-sheet";
import { TICKER_TYPE_LABEL } from "@/lib/ticker-search";
import type { MarketQuote } from "@/lib/types";

const brl = (v: number | null) => {
  const s = fmtPrice(v);
  return s === "—" ? s : `R$ ${s}`;
};

/** Ficha de uma ação/fundo sem análise diária da IA: cotação, gráfico, indicadores, proventos e perfil. */
export function StockSheetView({
  sheet: s,
  market,
  status,
  docs,
}: {
  sheet: StockSheet;
  market: MarketQuote[];
  status: TradingStatus;
  docs: CvmDocument[];
}) {
  const dayAbs = s.price != null && s.prevClose != null ? s.price - s.prevClose : null;
  const pos52 = rangePosition(s.low52, s.high52, s.price);
  const tags = [s.type ? TICKER_TYPE_LABEL[s.type] : null, s.summary?.setor || s.info?.sector].filter(Boolean) as string[];
  const indicators = sheetIndicators(s);
  const performance = sheetPerformance(s);
  const caveat = sheetCaveat(s);
  const facts = s.info ? companyFacts(s.info) : null;

  return (
    <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-4 px-4 py-8">
      <Link href="/" className="inline-flex items-center gap-1.5 self-start text-[13px] text-muted hover:text-foreground">
        <ArrowLeft size={14} /> Voltar ao painel
      </Link>

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h1 className="ticker">{s.code}</h1>
            {s.name && <span className="text-base text-muted">{s.name}</span>}
          </div>
          {tags.length > 0 && (
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {tags.map((t) => (
                <span key={t} className="tag text-muted">{t}</span>
              ))}
            </div>
          )}
          <p className="mt-2 max-w-xl text-xs text-muted">
            Este papel não está na análise diária da IA. A ficha mostra os dados públicos do Yahoo Finance
            {s.asOf && (
              <>
                {" "}de <span className="mono">{fmtDateTime(s.asOf)}</span>
              </>
            )}
            , sem nota nem recomendação.
          </p>
        </div>
        <MarketPanel
          quotes={market}
          status={status}
          className="w-full sm:w-[460px]"
          footnote={market.length ? `${quotesNote(market)}${status.open ? "" : ` O pregão reabre ${status.reopens}.`}` : undefined}
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs text-muted">Último preço</p>
              <p className="price-xl mt-1.5">{brl(s.price)}</p>
            </div>
            <div className="flex flex-col items-end gap-1.5">
              {s.change != null && (
                <span className={`mono rounded-md px-2 py-0.5 text-[13px] font-semibold ${s.change >= 0 ? "su" : "dn"} tone-bg`}>
                  {fmtPct(s.change)}
                </span>
              )}
              {dayAbs != null && (
                <span className={`mono text-xs ${posNegClass(dayAbs)}`}>
                  {dayAbs >= 0 ? "+" : "−"}R$ {fmtPrice(Math.abs(dayAbs))} no dia
                </span>
              )}
            </div>
          </div>
          {(s.dayLow != null || s.low52 != null) && (
            <div className="grid grid-cols-1 gap-4 border-t border-line pt-3 sm:grid-cols-2">
              <RangeBar label="Faixa do dia" low={s.dayLow} high={s.dayHigh} value={s.price} aside={s.volume != null ? `Vol. ${fmtCompact(s.volume)}` : undefined} />
              <RangeBar label="Faixa de 52 semanas" low={s.low52} high={s.high52} value={s.price} aside={pos52 != null ? `${pos52}% da faixa` : undefined} />
            </div>
          )}
        </MarketPanel>
      </div>

      <div className="flex flex-wrap gap-4">
        <Card className="min-w-0 grow-[2] basis-[560px]" title={`Gráfico · ${s.bars.length} pregões`} aside={<ChartLegend />}>
          <PriceChart bars={s.bars} />
        </Card>
        <Card className="grow basis-[320px]" title="Desempenho">
          <Rows rows={performance} />
        </Card>
      </div>

      <div className="flex flex-wrap gap-4">
        <Card className="min-w-0 grow-[2] basis-[460px]" title="Indicadores" aside={<span className="tag text-muted">Yahoo Finance</span>}>
          {indicators.length > 1 ? (
            <Rows rows={indicators} columns />
          ) : (
            <p className="text-[13px] text-muted">O Yahoo Finance não trouxe indicadores fundamentalistas para este papel.</p>
          )}
          {caveat && <p className="mt-3 text-xs text-muted">{caveat}</p>}
        </Card>
        <Card className="min-w-0 grow basis-[320px]" title="Proventos">
          <div className="flex flex-col gap-3 text-[13px]">
            <div className="grid grid-cols-3 gap-2.5">
              <Mini label="DY 12m" value={fmtPctAbs(s.dy12)} />
              <Mini label="Pago em 12m" value={brl(s.div12)} />
              <Mini label="Pagamentos" value={s.divFromEvents ? String(s.divCount12) : "—"} />
            </div>
            {s.dividends.length ? (
              <ul className="max-h-[220px] overflow-y-auto">
                {s.dividends.map((d) => (
                  <li key={d.date} className="flex justify-between border-b border-line py-1.5">
                    <span className="mono text-muted">{fmtDate(d.date)}</span>
                    <span className="mono">{brl(d.value)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-muted">
                {s.div12 != null
                  ? "O Yahoo não trouxe as datas dos pagamentos; o total de 12 meses acima é o informado por ele."
                  : "Sem proventos registrados no Yahoo nos últimos 2 anos."}
              </p>
            )}
            <p className="text-xs text-muted">Data-com e valor por ação/cota, como o Yahoo registra. Confira no RI ou no informe do fundo.</p>
          </div>
        </Card>
      </div>

      {(s.summary || s.info?.description) && (
        <Card title="Sobre a empresa">
          <div className="flex flex-col gap-2.5 text-sm leading-[1.6]">
            {s.summary ? (
              <>
                <p>{s.summary.o_que_faz}</p>
                {s.summary.pontos.length > 0 && (
                  <ul className="list-disc pl-[18px] text-muted">
                    {s.summary.pontos.map((p) => <li key={p}>{p}</li>)}
                  </ul>
                )}
              </>
            ) : (
              <>
                <p className="text-muted">{s.info?.description}</p>
                <p className="text-xs text-muted">Descrição do Yahoo Finance, em inglês.</p>
              </>
            )}
            {(facts || s.info?.website) && (
              <p className="text-xs text-muted">
                {facts}
                {facts && s.info?.website && " · "}
                {s.info?.website && (
                  <a href={s.info.website} target="_blank" rel="noopener noreferrer" className="underline">
                    Site da empresa
                  </a>
                )}
              </p>
            )}
          </div>
        </Card>
      )}

      <Card title="Comunicados à CVM · últimos 6 meses">
        <CvmDocList docs={docs} />
      </Card>

      <Disclaimer>
        Dados públicos do Yahoo Finance, com cerca de 15 minutos de atraso, podendo ter falhas ou lacunas. Não é recomendação de investimento.
      </Disclaimer>
    </main>
  );
}

function Rows({ rows, columns = false }: { rows: SheetRow[]; columns?: boolean }) {
  return (
    <dl className={`grid gap-x-5 gap-y-1 text-[13px] ${columns ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-1"}`}>
      {rows.map((r) => (
        <div key={r.label} className="flex justify-between gap-3 border-b border-line py-1.5">
          <dt className="text-muted">{r.hint ? <InfoTip text={r.hint}>{r.label}</InfoTip> : r.label}</dt>
          <dd className={`mono truncate text-right ${r.cls ?? ""}`}>{r.value}</dd>
        </div>
      ))}
    </dl>
  );
}

function Mini({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-[10px] border border-line p-2.5">
      <p className="text-[11px] text-muted">{label}</p>
      <p className="mono mt-1 text-[15px] font-semibold">{value}</p>
    </div>
  );
}
