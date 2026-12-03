import { useQueryClient } from "@tanstack/react-query";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api, configureApi, type User } from "./api";
import { persister } from "./offline";
import { storage } from "./storage";

const TOKEN_KEY = "session-token";
const USER_KEY = "session-user";

type Session = {
  ready: boolean;
  token: string | null;
  user: User | null;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
};

const SessionContext = createContext<Session | null>(null);

/**
 * Sessão do app: o mesmo JWT da web (7 dias), guardado no armazenamento seguro
 * do aparelho (Keychain no iOS, Keystore no Android). Um 401 da API encerra a sessão.
 */
export function SessionProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [ready, setReady] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);

  const signOut = useCallback(async () => {
    setToken(null);
    setUser(null);
    queryClient.clear();
    // O cache offline é do usuário que saiu: não pode aparecer para o próximo.
    await Promise.all([storage.remove(TOKEN_KEY), storage.remove(USER_KEY), persister.removeClient()]);
  }, [queryClient]);

  useEffect(() => {
    configureApi(token, () => void signOut());
  }, [token, signOut]);

  useEffect(() => {
    (async () => {
      try {
        const [t, u] = await Promise.all([storage.get(TOKEN_KEY), storage.get(USER_KEY)]);
        if (t) {
          configureApi(t, null);
          setToken(t);
          setUser(u ? (JSON.parse(u) as User) : null);
        }
      } finally {
        setReady(true);
      }
    })();
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    const res = await api.login(email.trim(), password);
    await Promise.all([
      storage.set(TOKEN_KEY, res.token),
      storage.set(USER_KEY, JSON.stringify(res.user)),
    ]);
    configureApi(res.token, null);
    setUser(res.user);
    setToken(res.token);
  }, []);

  const value = useMemo(() => ({ ready, token, user, signIn, signOut }), [ready, token, user, signIn, signOut]);
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error("useSession fora do SessionProvider");
  return ctx;
}
