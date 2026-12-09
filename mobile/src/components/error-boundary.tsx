import { Component, type ReactNode } from "react";
import { Pressable, View } from "react-native";
import { T } from "@/components/text";
import { reportClientError } from "@/lib/api";
import { radius, usePalette } from "@/theme";

/**
 * Segura erros de exibição de um pedaço da tela, para que ele não feche o app.
 * `fallback` recebe `reset`, que tenta exibir de novo.
 */
export class ErrorBoundary extends Component<
  { where: string; fallback: (reset: () => void) => ReactNode; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    reportClientError(error, this.props.where);
  }

  reset = () => this.setState({ failed: false });

  render() {
    return this.state.failed ? this.props.fallback(this.reset) : this.props.children;
  }
}

/** Aviso de erro com um botão de ação (usado no painel do assistente e na tela de erro geral). */
export function ErrorNotice({ title, text, action, onPress }: { title: string; text: string; action: string; onPress: () => void }) {
  const p = usePalette();
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 10, padding: 24, backgroundColor: p.background }}>
      <T w={600} size={16} style={{ textAlign: "center" }}>{title}</T>
      <T size={13} color="muted" style={{ textAlign: "center" }}>{text}</T>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        style={{ marginTop: 6, backgroundColor: p.brand, borderRadius: radius.nav, paddingVertical: 10, paddingHorizontal: 18 }}
      >
        <T size={14} w={600} color="#ffffff">{action}</T>
      </Pressable>
    </View>
  );
}
