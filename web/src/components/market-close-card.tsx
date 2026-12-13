import { InfoTip } from "@/components/info-tip";
import { Card } from "@/components/ui";
import type { MarketClose } from "@/lib/db";
import { fmtIsoDay, fmtPct, posNegClass } from "@/lib/format";
import { GLOSSARY as G } from "@/lib/glossary";

/** Card "Fechamento do dia" do painel: índices, maiores altas e quedas e o texto do dia. */
export function MarketCloseCard({ close }: { close: MarketClose | null }) {
  if (!close) return null;
  const d = close.data;
  return (
    <Card
      title={`Fechamento de ${fmtIsoDay(close.date)}`}
      aside={<InfoTip text={G.fechamento}>Como é feito</InfoTip>}
    >
      <div className="flex flex-wrap gap-x-5 gap-y-2">
        {d.indices.map((i) => (
          <span key={i.simbolo} className="text-sm">
            <span className="text-muted">{i.nome} </span>
            <span className={`mono font-semibold ${posNegClass(i.variacao_pct)}`}>{fmtPct(i.variacao_pct)}</span>
          </span>
        ))}
      </div>
      <p className="mt-3 text-sm leading-relaxed">{close.texto}</p>
      {(d.maiores_altas.length > 0 || d.maiores_quedas.length > 0) && (
        <div className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
          <Movers title="Maiores altas" items={d.maiores_altas} />
          <Movers title="Maiores quedas" items={d.maiores_quedas} />
        </div>
      )}
      <p className="mt-3 text-[11px] text-muted">
        Altas e quedas entre as {d.acoes_acompanhadas} ações acompanhadas no painel.
        {close.model ? " Texto escrito pela IA só com estes números." : ""} Não é recomendação de investimento.
      </p>
    </Card>
  );
}

function Movers({ title, items }: { title: string; items: MarketClose["data"]["maiores_altas"] }) {
  if (items.length === 0) return null;
  return (
    <div>
      <p className="text-xs text-muted">{title}</p>
      <p className="mt-0.5">
        {items.map((s, i) => (
          <span key={s.codigo}>
            {i > 0 && " · "}
            <span className="mono font-semibold">{s.codigo}</span>{" "}
            <span className={`mono ${posNegClass(s.variacao_pct)}`}>{fmtPct(s.variacao_pct)}</span>
          </span>
        ))}
      </p>
    </div>
  );
}
