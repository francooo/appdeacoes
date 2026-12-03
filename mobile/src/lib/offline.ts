import AsyncStorage from "@react-native-async-storage/async-storage";
import NetInfo from "@react-native-community/netinfo";
import { createAsyncStoragePersister } from "@tanstack/query-async-storage-persister";
import { onlineManager } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";

/**
 * Cache offline: as respostas da API (só dados de ações e mercado) ficam salvas no
 * AsyncStorage e voltam ao abrir o app sem internet. O token NÃO entra aqui: ele
 * fica no armazenamento seguro (storage.ts). Sair do app apaga este cache.
 */

/** Dados guardados por até 7 dias, o mesmo prazo do token. */
export const CACHE_MAX_AGE = 7 * 24 * 60 * 60 * 1000;

/** Trocar quando o formato das respostas mudar, para descartar caches antigos. */
export const CACHE_BUSTER = "v1";

export const persister = createAsyncStoragePersister({
  storage: AsyncStorage,
  key: "query-cache",
  throttleTime: 1000,
});

// O React Query pausa as buscas sem rede e retoma quando ela volta.
onlineManager.setEventListener((setOnline) =>
  NetInfo.addEventListener((s) => setOnline(s.isConnected !== false)),
);

export function useIsOnline() {
  return useSyncExternalStore(
    (cb) => onlineManager.subscribe(cb),
    () => onlineManager.isOnline(),
  );
}
