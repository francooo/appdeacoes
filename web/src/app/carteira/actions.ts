"use server";

import { cookies } from "next/headers";
import { refresh } from "next/cache";
import {
  addCashMove,
  addTrade,
  checkCash,
  parseCashCheck,
  parseCashInput,
  parsePlanInput,
  parseTradeInput,
  PortfolioError,
  previewRenewPlan,
  refreshPlan,
  renewPlan,
  revokeCashMove,
  revokeTrade,
  updatePlan,
} from "@/lib/portfolio-db";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/session";
import { reviewPosition, ReviewError } from "@/lib/position-review-server";
import type { PositionReview } from "@/lib/position-review";
import type { RenewPreview } from "@/lib/portfolio";

export type ActionState = { error: string | null; ok: boolean };

/** Usuário da sessão: o user_id nunca vem do formulário. */
async function userId() {
  const s = await verifySessionToken((await cookies()).get(SESSION_COOKIE)?.value);
  if (!s) throw new PortfolioError(401, "Sessão expirada. Entre novamente.");
  return s.userId;
}

async function run(fn: () => Promise<void>): Promise<ActionState> {
  try {
    await fn();
    refresh();
    return { error: null, ok: true };
  } catch (e) {
    return { error: e instanceof PortfolioError ? e.message : "Não foi possível salvar. Tente de novo.", ok: false };
  }
}

const form = (fd: FormData) => Object.fromEntries([...fd.entries()].map(([k, v]) => [k, typeof v === "string" ? v : ""]));

export async function addTradeAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => addTrade(await userId(), parseTradeInput(form(fd))));
}

export async function updatePlanAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const data = form(fd);
  return run(async () => updatePlan(await userId(), String(data.code ?? "").toUpperCase(), parsePlanInput(data)));
}

export async function refreshPlanAction(code: string): Promise<ActionState> {
  return run(async () => refreshPlan(await userId(), code.toUpperCase()));
}

/** Prévia do plano renovado (não grava). */
export async function previewRenewAction(code: string): Promise<{ preview: RenewPreview | null; error: string | null }> {
  try {
    return { preview: await previewRenewPlan(await userId(), code.toUpperCase()), error: null };
  } catch (e) {
    return { preview: null, error: e instanceof PortfolioError ? e.message : "Não foi possível calcular o plano novo agora." };
  }
}

/** Renova o plano: faixas novas a partir do preço de hoje e o prazo recomeçando hoje. */
export async function renewPlanAction(code: string): Promise<ActionState> {
  return run(async () => {
    await renewPlan(await userId(), code.toUpperCase());
  });
}

export async function revokeTradeAction(id: number): Promise<ActionState> {
  return run(async () => revokeTrade(await userId(), id));
}

export async function addCashAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => addCashMove(await userId(), parseCashInput(form(fd))));
}

export async function revokeCashAction(id: number): Promise<ActionState> {
  return run(async () => revokeCashMove(await userId(), id));
}

export async function checkCashAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const { saldo, ajustar } = parseCashCheck(form(fd));
    await checkCash(await userId(), saldo, ajustar);
  });
}

/**
 * Revisão da posição: devolve a do dia (ou gera, chamando a IA). `atualizar` revoga a
 * do dia e gera outra. A etiqueta de risco na lista muda junto (refresh).
 */
export async function positionReviewAction(code: string, atualizar = false): Promise<{ review: PositionReview | null; error: string | null }> {
  try {
    const review = await reviewPosition(await userId(), code.toUpperCase(), atualizar);
    refresh();
    return { review, error: null };
  } catch (e) {
    const known = e instanceof ReviewError || e instanceof PortfolioError;
    return { review: null, error: known ? e.message : "Não foi possível gerar a revisão agora. Tente de novo." };
  }
}

