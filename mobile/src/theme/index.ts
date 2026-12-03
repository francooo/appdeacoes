import { useColorScheme } from "react-native";
import { dark, light, type Palette } from "./tokens";

export * from "./tokens";

/** Paleta do tema atual: segue o sistema operacional (escuro por padrão). */
export function usePalette(): Palette {
  return useColorScheme() === "light" ? light : dark;
}
