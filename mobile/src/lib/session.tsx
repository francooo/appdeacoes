import { useQueryClient } from "@tanstack/react-query";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { Alert } from "react-native";
import { api, configureApi, type User } from "./api";
import { authenticate, biometricAvailable, biometricLabel } from "./biometric";
import { disableReminder } from "./daily-reminder";
import { disablePortfolioAlerts } from "./portfolio-alerts";
import { persister } from "./offline";
import { storage, TOKEN_KEY } from "./storage";


const USER_KEY = "session-user";
/** "on" | "off"; ausente = ainda não perguntamos. */
const BIO_KEY = "biometric-unlock";

type Biometric = { available: boolean; label: string; enabled: boolean };

type Session = {
  ready: boolean;
  /** Há sessão salva, mas a biometria ainda não foi confirmada nesta abertura. */
  locked: boolean;
  token: string | null;
  user: User | null;
  biometric: Biometric;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  unlock: () => Promise<boolean>;
  setBiometric: (enabled: boolean) => Promise<void>;
};

const SessionContext = createContext<Session | null>(null);

/**
 * Sessão do app: o mesmo JWT da web (7 dias), guardado no armazenamento seguro
 * do aparelho (Keychain no iOS, Keystore no Android). Um 401 da API encerra a sessão.
 * Com a biometria ligada, o token salvo só é usado depois da digital ou do rosto.
 */
export function SessionProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [ready, setReady] = useState(false);
  const [locked, setLocked] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [biometric, setBio] = useState<Biometric>({ available: false, label: "biometria", enabled: false });

  const signOut = useCallback(async () => {
    setToken(null);
    setUser(null);
    setLocked(false);
    setBio((b) => ({ ...b, enabled: false }));
    queryClient.clear();
    // Cache offline, biometria e aviso diário são escolhas do usuário que saiu.
    await Promise.all([
      disableReminder(),
      disablePortfolioAlerts(),
      storage.remove(TOKEN_KEY),
      storage.remove(USER_KEY),
      storage.remove(BIO_KEY),
      persister.removeClient(),
    ]);
  }, [queryClient]);

  useEffect(() => {
    configureApi(token, () => void signOut());
  }, [token, signOut]);

  useEffect(() => {
    (async () => {
      try {
        const [t, u, pref, available, label] = await Promise.all([
          storage.get(TOKEN_KEY),
          storage.get(USER_KEY),
          storage.get(BIO_KEY),
          biometricAvailable(),
          biometricLabel(),
        ]);
        const enabled = pref === "on" && available;
        setBio({ available, label, enabled });
        if (t) {
          configureApi(t, null);
          setToken(t);
          setUser(u ? (JSON.parse(u) as User) : null);
          setLocked(enabled);
        }
      } finally {
        setReady(true);
      }
    })();
  }, []);

  const unlock = useCallback(async () => {
    const ok = await authenticate();
    if (ok) setLocked(false);
    return ok;
  }, []);

  const setBiometric = useCallback(
    async (enabled: boolean) => {
      // Ligar exige confirmar a biometria agora: prova que é o dono do aparelho.
      if (enabled && !(await authenticate())) return;
      await storage.set(BIO_KEY, enabled ? "on" : "off");
      setBio((b) => ({ ...b, enabled }));
    },
    [],
  );

  const signIn = useCallback(
    async (email: string, password: string) => {
      const res = await api.login(email.trim(), password);
      await Promise.all([
        storage.set(TOKEN_KEY, res.token),
        storage.set(USER_KEY, JSON.stringify(res.user)),
      ]);
      configureApi(res.token, null);
      setUser(res.user);
      setToken(res.token);

      // Primeiro login neste aparelho: oferece a biometria uma vez.
      if (biometric.available && (await storage.get(BIO_KEY)) === null) {
        const label = biometric.label;
        Alert.alert(
          `Desbloquear com ${label}?`,
          `Na próxima vez que abrir o app, use ${label === "digital" || label === "biometria" ? "a" : "o"} ${label} em vez da senha. Dá para mudar no menu da conta.`,
          [
            { text: "Agora não", style: "cancel", onPress: () => void storage.set(BIO_KEY, "off") },
            { text: "Ativar", onPress: () => void setBiometric(true) },
          ],
        );
      }
    },
    [biometric.available, biometric.label, setBiometric],
  );

  const value = useMemo(
    () => ({ ready, locked, token, user, biometric, signIn, signOut, unlock, setBiometric }),
    [ready, locked, token, user, biometric, signIn, signOut, unlock, setBiometric],
  );
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error("useSession fora do SessionProvider");
  return ctx;
}
