import { connection } from "next/server";
import { fmtQuote, quotesNote, StatusDot } from "@/components/market-panel";
import { Sparkline } from "@/components/sparkline";
import { getLatestAnalyses, getMarket, getSparklines } from "@/lib/db";
import { fmtDayMonth, fmtMoney, fmtPct, fmtPrice, pickNum, posNegClass } from "@/lib/format";
import { tradingStatus } from "@/lib/market";

/**
 * Painel "Mercado de hoje" do login: Ibovespa em destaque, dólar, Brent e a tabela
 * das ações acompanhadas. É público (fica antes do login), por decisão do produto.
 */
export async function MarketToday() {
  await connection(); // usa a hora atual (status do pregão)
  const [market, analyses, sparks] = await Promise.all([getMarket(60), getLatestAnalyses(), getSparklines(30)]);
  if (!market.length && !analyses.length) return null;

  const status = tradingStatus();
  const ibov = market.find((q) => q.key === "ibov");
  const others = market.filter((q) => q.key !== "ibov");
  const rows = analyses
    .map((a) => {
      const raw = a.raw_result ?? {};
      return { a, raw, price: pickNum(raw, "current_price"), change: pickNum(raw, "change_pct") };
    })
    .sort((x, y) => (y.change ?? -Infinity) - (x.change ?? -Infinity));
  const up = rows.filter((r) => (r.change ?? 0) > 0).length;
  const down = rows.filter((r) => (r.change ?? 0) < 0).length;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">Mercado de hoje</h2>
        <StatusDot
          status={{
            ...status,
            label: `${status.label}${!status.open && market[0] ? `, fechamento de ${fmtDayMonth(market[0].date)}` : ""}`,
          }}
          className="text-[13px] text-muted"
        />
      </div>

      {ibov && (
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[13px] text-muted">Ibovespa</p>
            <div className="mt-1 flex flex-wrap items-center gap-3">
              <span className="mono text-[44px] font-semibold leading-none tracking-[-0.02em]">{fmtQuote(ibov)}</span>
              <span className={`mono rounded-md px-2 py-0.5 text-[13px] font-semibold ${(ibov.changePct ?? 0) >= 0 ? "su" : "dn"} tone-bg`}>
                {fmtPct(ibov.changePct)}
              </span>
            </div>
            {ibov.low != null && ibov.high != null && (
              <p className="mono mt-2 text-xs text-muted">
                Mín. {fmtQuote({ key: "ibov", close: ibov.low })} · Máx. {fmtQuote({ key: "ibov", close: ibov.high })}
              </p>
            )}
          </div>
          <div className="w-full sm:w-[260px]">
            <Sparkline values={ibov.series} height={72} area={false} />
          </div>
        </div>
      )}

      {others.length > 0 && (
        <div className="grid grid-cols-2 gap-3">
          {others.map((q) => (
            <div key={q.key} className="rounded-[10px] border border-line px-4 py-3">
              <p className="text-xs text-muted">{q.label}</p>
              <div className="mt-1 flex items-baseline justify-between gap-2">
                <span className="mono text-[15px] font-semibold">{fmtQuote(q)}</span>
                <span className={`mono text-xs ${posNegClass(q.changePct)}`}>{fmtPct(q.changePct)}</span>
              </div>
            </div>
          ))}
        </div>
      )}

      {rows.length > 0 && (
        <section className="card overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
            <h3 className="card-title">Ações acompanhadas</h3>
            <p className="text-xs text-muted">
              {up} em alta, {down} em queda
            </p>
          </div>
          <div className="table-wrap">
            <table className="table" style={{ minWidth: 420 }}>
              <thead>
                <tr>
                  <th>Ação</th>
                  <th>30 dias</th>
                  <th className="num">Preço</th>
                  <th className="num">Dia</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ a, raw, price, change }) => (
                  <tr key={a.code}>
                    <td className="whitespace-nowrap">
                      <span className="mono font-semibold">{a.code}</span>{" "}
                      <span className="text-xs text-muted">{a.name}</span>
                    </td>
                    <td><Sparkline values={sparks[a.code] ?? []} height={18} width={72} area={false} /></td>
                    <td className="num">{price != null ? fmtMoney(price, raw) : fmtPrice(null)}</td>
                    <td className="num">
                      {change != null ? (
                        <span className={`rounded-md px-1.5 py-0.5 text-xs font-semibold ${change >= 0 ? "su" : "dn"} tone-bg`}>
                          {fmtPct(change)}
                        </span>
                      ) : (
                        "—"
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {market.length > 0 && <p className="text-xs text-muted">{quotesNote(market)}</p>}
    </div>
  );
}
