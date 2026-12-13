import { Pill } from "@/components/ui";
import { CVM_SOURCE, cvmCategory, type CvmDocument } from "@/lib/cvm";
import { fmtIsoDay } from "@/lib/format";

/** Lista de documentos à CVM: categoria, assunto e data; o resumo abre ao clicar. */
export function CvmDocList({ docs, showCode = false }: { docs: CvmDocument[]; showCode?: boolean }) {
  if (docs.length === 0) return <p className="text-sm text-muted">Nenhum fato relevante ou comunicado no período.</p>;
  return (
    <div className="flex flex-col gap-2">
      <ul className="flex flex-col divide-y divide-[var(--line)]">
        {docs.map((d) => {
          const cat = cvmCategory(d.categoria);
          return (
            <li key={`${d.protocolo}-${d.versao}`} className="py-2">
              <details className="group">
                <summary className="flex cursor-pointer list-none flex-wrap items-center gap-2 text-sm">
                  <span className="mono text-xs text-muted">{fmtIsoDay(d.data_entrega)}</span>
                  {showCode && <span className="mono font-semibold">{d.codigos.join("/")}</span>}
                  <Pill tone={cat.tone} size="sm">{cat.label}</Pill>
                  <span className="min-w-0 flex-1">{d.assunto ?? d.empresa ?? ""}</span>
                  <span className="text-xs text-muted group-open:hidden">ver resumo</span>
                </summary>
                <div className="mt-2 rounded-md bg-[var(--surface-2)] p-3 text-sm leading-relaxed">
                  <p>{d.resumo ?? "Sem resumo: o PDF não pôde ser lido automaticamente (ex.: documento escaneado)."}</p>
                  <a href={d.link} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block text-xs font-semibold underline">
                    Ver documento na CVM
                  </a>
                </div>
              </details>
            </li>
          );
        })}
      </ul>
      <p className="text-[11px] text-muted">{CVM_SOURCE}</p>
    </div>
  );
}
