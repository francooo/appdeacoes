import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";

/**
 * Estado do assistente flutuante, compartilhado pelo app: qualquer tela abre o
 * painel (ex.: a folha "Sobre a empresa" com o código da ação).
 */
type AssistantState = { visible: boolean; code?: string; open: (code?: string) => void; close: () => void };

const Ctx = createContext<AssistantState>({ visible: false, open: () => {}, close: () => {} });

export function AssistantProvider({ children }: { children: ReactNode }) {
  const [visible, setVisible] = useState(false);
  const [code, setCode] = useState<string | undefined>(undefined);
  const open = useCallback((c?: string) => {
    setCode(c);
    setVisible(true);
  }, []);
  const close = useCallback(() => setVisible(false), []);
  const value = useMemo(() => ({ visible, code, open, close }), [visible, code, open, close]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useAssistant = () => useContext(Ctx);
