import { Text, type TextProps, type TextStyle } from "react-native";
import { fonts, usePalette, type Palette, type Weight } from "@/theme";

export type ColorKey = "fg" | "muted" | "pos" | "neg" | "amb";

export function colorOf(p: Palette, c: ColorKey | string | undefined) {
  switch (c) {
    case undefined:
    case "fg":
      return p.foreground;
    case "muted":
      return p.muted;
    case "pos":
      return p.pos;
    case "neg":
      return p.neg;
    case "amb":
      return p.amb;
    default:
      return c; // cor literal
  }
}

/** Classe da web ("pos" | "neg" | "") → cor. */
export function posNegColor(p: Palette, cls: string) {
  return cls === "pos" ? p.pos : cls === "neg" ? p.neg : p.foreground;
}

/**
 * Texto do design system: Geist (ou Geist Mono com números tabulares),
 * tamanho em px como na web e cor por token.
 */
export function T({
  size = 14,
  w = 400,
  mono = false,
  color,
  lh,
  style,
  ...rest
}: TextProps & { size?: number; w?: Weight; mono?: boolean; color?: ColorKey | string; lh?: number }) {
  const p = usePalette();
  const base: TextStyle = {
    fontFamily: (mono ? fonts.mono : fonts.sans)[w],
    fontSize: size,
    color: colorOf(p, color),
    lineHeight: lh ? Math.round(size * lh) : undefined,
    fontVariant: mono ? ["tabular-nums"] : undefined,
  };
  return <Text {...rest} style={[base, style]} />;
}
