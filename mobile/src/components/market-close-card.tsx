import { View } from "react-native";
import { InfoTip } from "@/components/market";
import { T } from "@/components/text";
import { Card } from "@/components/ui";
import { fmtIsoDay, fmtPct, GLOSSARY as G, posNegClass, type MarketClose } from "@/lib/shared";

/** Card "Fechamento do dia" do painel: índices, maiores altas e quedas e o texto do dia. */
export function MarketCloseCard({ close }: { close: MarketClose | null | undefined }) {
  if (!close) return null;
  const d = close.data;
  return (
    <Card title={`Fechamento de ${fmtIsoDay(close.date)}`} aside={<InfoTip text={G.fechamento}>Como é feito</InfoTip>} style={{ gap: 10 }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 14, rowGap: 4 }}>
        {d.indices.map((i) => (
          <T key={i.simbolo} size={13}>
            <T size={13} color="muted">{`${i.nome} `}</T>
            <T size={13} mono w={600} color={posNegClass(i.variacao_pct) || undefined}>{fmtPct(i.variacao_pct)}</T>
          </T>
        ))}
      </View>
      <T size={13} lh={1.5}>{close.texto}</T>
      <Movers title="Maiores altas" items={d.maiores_altas} />
      <Movers title="Maiores quedas" items={d.maiores_quedas} />
      <T size={11} color="muted">
        {`Altas e quedas entre as ${d.acoes_acompanhadas} ações acompanhadas no painel.${close.model ? " Texto escrito pela IA só com estes números." : ""} Não é recomendação de investimento.`}
      </T>
    </Card>
  );
}

function Movers({ title, items }: { title: string; items: MarketClose["data"]["maiores_altas"] }) {
  if (items.length === 0) return null;
  return (
    <View style={{ gap: 2 }}>
      <T size={11} color="muted">{title}</T>
      <T size={13}>
        {items.map((s, i) => (
          <T key={s.codigo} size={13}>
            {i > 0 ? " · " : ""}
            <T size={13} mono w={600}>{s.codigo}</T>
            <T size={13} mono color={posNegClass(s.variacao_pct) || undefined}>{` ${fmtPct(s.variacao_pct)}`}</T>
          </T>
        ))}
      </T>
    </View>
  );
}
