/**
 * Fatos relevantes e comunicados à CVM (b3/cvm_documents.py). Código puro: a web e
 * o app usam via @shared.
 */
import type { Tone } from "./format";

export type CvmDocument = {
  protocolo: string;
  versao: number;
  codigos: string[];
  empresa: string | null;
  categoria: string;
  assunto: string | null;
  /** "2026-12-11" */
  data_entrega: string;
  link: string;
  /** Resumo da IA; null se o PDF não pôde ser lido (ex.: escaneado). */
  resumo: string | null;
};

export const CVM_CATEGORY: Record<string, { label: string; tone: Tone }> = {
  "Fato Relevante": { label: "Fato relevante", tone: "up" },
  "Comunicado ao Mercado": { label: "Comunicado", tone: "ne" },
  "Aviso aos Acionistas": { label: "Aviso aos acionistas", tone: "su" },
  "Relatório Proventos": { label: "Proventos", tone: "su" },
};

export const cvmCategory = (c: string) => CVM_CATEGORY[c] ?? { label: c, tone: "ne" as Tone };

/** Documentos de uma ação, do mais novo para o mais antigo. */
export function docsFor(code: string, docs: CvmDocument[]): CvmDocument[] {
  return docs.filter((d) => d.codigos.includes(code)).sort((a, b) => b.data_entrega.localeCompare(a.data_entrega));
}

/** "Fato relevante: Novo plano de recompra de ações" (assunto em branco vira só a categoria). */
export function cvmTitle(d: CvmDocument): string {
  const cat = cvmCategory(d.categoria).label;
  return d.assunto ? `${cat}: ${d.assunto}` : cat;
}

/** Documento entregue nos últimos `days` dias corridos (para o selo "Comunicado novo"). */
export function isRecentDoc(d: CvmDocument, today: string, days = 2): boolean {
  const ms = Date.parse(`${today}T12:00:00Z`) - Date.parse(`${d.data_entrega}T12:00:00Z`);
  return ms >= 0 && ms <= days * 86_400_000;
}

export const CVM_SOURCE = "Fonte: CVM (documentos enviados pela companhia). Resumo escrito pela IA a partir do PDF; confira o documento original. Não é recomendação de investimento.";
