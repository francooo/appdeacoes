import { useSafeAreaInsets } from "react-native-safe-area-context";

/** Altura da barra de abas sem a área do sistema (a mesma usada em app/(tabs)/_layout.tsx). */
export const TAB_BAR_BASE = 58;

/** Altura total da barra de abas, incluindo a barra de navegação do Android / home do iPhone. */
export function useTabBarHeight() {
  return TAB_BAR_BASE + useSafeAreaInsets().bottom;
}
