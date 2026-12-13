import * as Notifications from "expo-notifications";
import { AndroidImportance } from "expo-notifications";
import { useCallback, useEffect, useState } from "react";
import { Platform } from "react-native";
import { storage } from "./storage";

/**
 * Aviso diário: notificação LOCAL, agendada pelo próprio celular. Não passa por
 * servidor, banco ou Firebase. Toca às 19h (hora do aparelho) de segunda a sexta,
 * depois da análise das 18h30. O texto é fixo: o app só busca os números ao abrir.
 */

const KEY = "daily-reminder";
/** Muda quando o texto do aviso muda: os avisos já agendados são refeitos com o texto novo. */
const TEXT_VERSION = "2";
const VERSION_KEY = "daily-reminder-text";
const CHANNEL = "aviso-diario";
const HOUR = 19;
/** Domingo = 1 ... sábado = 7 (convenção do expo-notifications). */
const WEEKDAYS = [2, 3, 4, 5, 6];
const id = (weekday: number) => `aviso-diario-${weekday}`;

/** Agendamento local não existe na web: lá o interruptor nem aparece. */
export const reminderSupported = Platform.OS !== "web";

// Com o app aberto, o aviso aparece como banner também.
if (reminderSupported) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
}

async function cancelAll() {
  await Promise.all(WEEKDAYS.map((d) => Notifications.cancelScheduledNotificationAsync(id(d)).catch(() => {})));
}

/** Liga o aviso. Devolve false se o usuário negar a permissão de notificações. */
export async function enableReminder() {
  const perm = await Notifications.requestPermissionsAsync();
  if (!perm.granted) return false;
  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync(CHANNEL, {
      name: "Aviso diário",
      importance: AndroidImportance.DEFAULT,
    });
  }
  await cancelAll();
  for (const weekday of WEEKDAYS) {
    await Notifications.scheduleNotificationAsync({
      identifier: id(weekday),
      content: { title: "Fechamento do mercado pronto", body: "Índices, maiores altas e quedas e a análise do dia. Toque para ver o painel.", data: { url: "/" } },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
        channelId: CHANNEL,
        weekday,
        hour: HOUR,
        minute: 0,
      },
    });
  }
  await storage.set(KEY, "on");
  await storage.set(VERSION_KEY, TEXT_VERSION);
  return true;
}

export async function disableReminder() {
  if (reminderSupported) await cancelAll();
  await storage.remove(KEY);
  await storage.remove(VERSION_KEY);
}

/** Estado do interruptor no menu da conta. */
export function useDailyReminder() {
  const [enabled, setEnabled] = useState(false);
  const [denied, setDenied] = useState(false);

  useEffect(() => {
    if (!reminderSupported) return;
    void Promise.all([storage.get(KEY), storage.get(VERSION_KEY)]).then(([v, version]) => {
      setEnabled(v === "on");
      // Aviso agendado com o texto antigo: reagenda (a permissão já foi dada, não pergunta de novo).
      if (v === "on" && version !== TEXT_VERSION) void enableReminder();
    });
  }, []);

  const set = useCallback(async (on: boolean) => {
    if (on) {
      const ok = await enableReminder();
      setDenied(!ok);
      setEnabled(ok);
    } else {
      await disableReminder();
      setDenied(false);
      setEnabled(false);
    }
  }, []);

  return { supported: reminderSupported, enabled, denied, set };
}
