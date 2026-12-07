import "server-only";
import { buildViews, RARE_EARTH_NOTES, validateBase, type Quote, type RareEarthBase } from "./index";
import raw from "./vinculos.json";

/**
 * Carrega a base curada (vinculos.json) e falha alto se ela estiver inválida:
 * a validação roda quando o módulo é carregado, então um vínculo sem fonte
 * derruba o `next build` antes de chegar à Vercel.
 */
const base = raw as RareEarthBase;
const errors = validateBase(base);
if (errors.length) {
  throw new Error(`Base de terras raras inválida:\n- ${errors.join("\n- ")}`);
}

/** Tickers da B3 com vínculo ativo, para buscar nota e preço. */
export const rareEarthTickers = [
  ...new Set(
    base.empresas
      .filter((c) => c.naB3 && c.ticker && base.vinculos.some((v) => v.empresa === c.id && !v.revogadoEm))
      .map((c) => c.ticker!),
  ),
];

export function loadRareEarths(quotes: Record<string, Quote> = {}) {
  return buildViews(base, quotes, RARE_EARTH_NOTES);
}
