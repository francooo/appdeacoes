/**
 * Máscara de valores em reais (web e app): os dígitos entram pela direita,
 * como numa maquininha. "1766" vira "17,66", então esquecer a vírgula não
 * transforma R$ 17,66 em R$ 1.766,00. Pontos e vírgulas digitados são ignorados.
 */

const MAX_DIGITS = 9; // até R$ 9.999.999,99

/** Aplica a máscara ao texto digitado. Vazio → { text: "", value: null }. */
export function maskCents(input: string): { text: string; value: number | null } {
  const digits = input.replace(/\D/g, "").replace(/^0+/, "").slice(0, MAX_DIGITS);
  if (!digits) return { text: "", value: null };
  const cents = Number(digits);
  return { text: centsText(cents / 100), value: cents / 100 };
}

/** Valor → texto da máscara ("1.234,56"); null → "". */
export function centsText(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return "";
  return value.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/** "R$ 1.766,00". */
export function brlText(value: number): string {
  return `R$ ${centsText(value)}`;
}
