import * as BackgroundTask from "expo-background-task";
import * as Notifications from "expo-notifications";
import { AndroidImportance, AndroidNotificationVisibility } from "expo-notifications";
import * as TaskManager from "expo-task-manager";
import { useCallback, useEffect, useState } from "react";
import { Platform } from "react-native";
import { fetchPortfolioWithToken } from "./api";
import { ALERT_KEYS, fmtPrice, type StatusKey } from "./shared";
import { storage, TOKEN_KEY } from "./storage";

/**
 * Avisos da carteira, checados pelo próprio celular em segundo plano (sem
 * Firebase e sem servidor novo). O Android decide quando rodar: a cada 15 min
 * ou mais, sem garantia de horário. Só checa em dia útil, das 10h às 17h30.
 *
 * Quando a orientação de uma posição MUDA para stop, alvo 1, alvo 2 ou reforço,
 * dispara uma notificação local. O último estado avisado fica no aparelho.
 */

export const PORTFOLIO_TASK = "carteira-checagem";
const ENABLED_KEY = "portfolio-alerts";
const STATE_KEY = "portfolio-alerts-state";
/** Último aviso de 52 semanas por ação: "2026-12-14:nova_maxima" (um por ação e por dia). */
const RANGE52_KEY = "portfolio-alerts-52w";
const CHANNEL = "carteira";

export const portfolioAlertsSupported = Platform.OS !== "web";

/** Dia útil entre 10h e 17h30 em Brasília (pregão + leilão de fechamento). */
function inTradingWindow(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Sao_Paulo",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  const minutes = Number(get("hour")) * 60 + Number(get("minute"));
  return !["Sat", "Sun"].includes(get("weekday")) && minutes >= 600 && minutes <= 1050;
}

const MESSAGES: Partial<Record<StatusKey, (code: string) => string>> = {
  stop: (c) => `${c}: stop atingido. O plano manda vender.`,
  alvo1: (c) => `${c}: alvo 1 atingido. Realizar parcial?`,
  alvo2: (c) => `${c}: alvo 2 atingido. Vender o restante?`,
  reforco: (c) => `${c}: momento de reforço pelo swing de hoje.`,
};

/** Confere a carteira e avisa o que mudou. Exportado para teste manual. */
export async function checkPortfolio() {
  if (!inTradingWindow()) return;
  const token = await storage.get(TOKEN_KEY);
  if (!token || (await storage.get(ENABLED_KEY)) !== "on") return;
  const data = await fetchPortfolioWithToken(token);
  const prev = JSON.parse((await storage.get(STATE_KEY)) ?? "{}") as Record<string, StatusKey>;
  const next: Record<string, StatusKey> = {};
  for (const p of data.open) {
    const key = p.status.key;
    next[p.code] = key;
    if (key !== prev[p.code] && ALERT_KEYS.includes(key)) {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: "Carteira",
          body: `${MESSAGES[key]?.(p.code) ?? p.status.label} Preço ~15 min atrasado.`,
          data: { url: "/carteira" },
        },
        trigger: Platform.OS === "android" ? { channelId: CHANNEL, seconds: 1, type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL } : null,
      });
    }
  }
  await storage.set(STATE_KEY, JSON.stringify(next));

  // Máxima ou mínima de 52 semanas renovada: um aviso por ação e por dia.
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
  const sent52 = JSON.parse((await storage.get(RANGE52_KEY)) ?? "{}") as Record<string, string>;
  const kept52: Record<string, string> = {};
  for (const p of data.open) {
    const ev = p.range52?.evento;
    if (sent52[p.code]?.startsWith(today)) kept52[p.code] = sent52[p.code];
    if ((ev !== "nova_maxima" && ev !== "nova_minima") || p.price == null) continue;
    const mark = `${today}:${ev}`;
    if (sent52[p.code] === mark) continue;
    const word = ev === "nova_maxima" ? "máxima" : "mínima";
    await Notifications.scheduleNotificationAsync({
      content: {
        title: "Carteira",
        body: `${p.code} renovou a ${word} de 52 semanas (R$ ${fmtPrice(p.price)}). Preço ~15 min atrasado.`,
        data: { url: "/carteira" },
      },
      trigger: Platform.OS === "android" ? { channelId: CHANNEL, seconds: 1, type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL } : null,
    });
    kept52[p.code] = mark;
  }
  await storage.set(RANGE52_KEY, JSON.stringify(kept52));
}

// A tarefa precisa ser definida no carregamento do módulo (importado na raiz do app).
if (portfolioAlertsSupported) {
  TaskManager.defineTask(PORTFOLIO_TASK, async () => {
    try {
      await checkPortfolio();
      return BackgroundTask.BackgroundTaskResult.Success;
    } catch {
      return BackgroundTask.BackgroundTaskResult.Failed;
    }
  });
}

export async function enablePortfolioAlerts() {
  const perm = await Notifications.requestPermissionsAsync();
  if (!perm.granted) return false;
  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync(CHANNEL, {
      name: "Avisos da carteira",
      importance: AndroidImportance.HIGH,
      // Dado financeiro pessoal: na tela bloqueada, só "conteúdo oculto".
      lockscreenVisibility: AndroidNotificationVisibility.PRIVATE,
    });
  }
  await storage.set(ENABLED_KEY, "on");
  await BackgroundTask.registerTaskAsync(PORTFOLIO_TASK, { minimumInterval: 15 });
  return true;
}

export async function disablePortfolioAlerts() {
  await storage.remove(ENABLED_KEY);
  await storage.remove(STATE_KEY);
  await storage.remove(RANGE52_KEY);
  if (portfolioAlertsSupported && (await TaskManager.isTaskRegisteredAsync(PORTFOLIO_TASK))) {
    await BackgroundTask.unregisterTaskAsync(PORTFOLIO_TASK);
  }
}

/** Estado do interruptor "Avisos da carteira" no menu da conta. */
export function usePortfolioAlerts() {
  const [enabled, setEnabled] = useState(false);
  const [denied, setDenied] = useState(false);

  useEffect(() => {
    if (!portfolioAlertsSupported) return;
    void Promise.all([storage.get(ENABLED_KEY), TaskManager.isTaskRegisteredAsync(PORTFOLIO_TASK)]).then(([v, registered]) =>
      setEnabled(v === "on" && registered),
    );
  }, []);

  const set = useCallback(async (on: boolean) => {
    if (on) {
      const ok = await enablePortfolioAlerts();
      setDenied(!ok);
      setEnabled(ok);
    } else {
      await disablePortfolioAlerts();
      setDenied(false);
      setEnabled(false);
    }
  }, []);

  return { supported: portfolioAlertsSupported, enabled, denied, set };
}
