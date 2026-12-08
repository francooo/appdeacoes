import type { ReactNode } from "react";
import Svg, { Circle, Line, Path, Polygon, Polyline, Rect } from "react-native-svg";
import { usePalette } from "@/theme";
import { T } from "./text";
import { View } from "react-native";

/** Ícones do design system (docs/design/tema-escuro/icones): grade 24×24, traço 2. */
type IconProps = { size?: number; color?: string; strokeWidth?: number };

function Icon({ size = 16, color, strokeWidth = 2, children }: IconProps & { children: ReactNode }) {
  const p = usePalette();
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color ?? p.foreground}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </Svg>
  );
}

export const AlertCircle = (p: IconProps) => (
  <Icon {...p}><Circle cx="12" cy="12" r="10" /><Line x1="12" y1="8" x2="12" y2="12" /><Line x1="12" y1="16" x2="12.01" y2="16" /></Icon>
);
export const WifiOff = (p: IconProps) => (
  <Icon {...p}>
    <Line x1="2" y1="2" x2="22" y2="22" />
    <Path d="M8.5 16.5a5 5 0 0 1 7 0" />
    <Path d="M2 8.82a15 15 0 0 1 4.17-2.65" />
    <Path d="M10.66 5c4.01-.36 8.14.9 11.34 3.76" />
    <Path d="M16.85 11.25a10 10 0 0 1 2.22 1.68" />
    <Path d="M5 13a10 10 0 0 1 5.24-2.76" />
    <Line x1="12" y1="20" x2="12.01" y2="20" />
  </Icon>
);
export const Info = (p: IconProps) => (
  <Icon {...p}><Circle cx="12" cy="12" r="10" /><Line x1="12" y1="16" x2="12" y2="12" /><Line x1="12" y1="8" x2="12.01" y2="8" /></Icon>
);
export const Search = (p: IconProps) => (
  <Icon {...p}><Circle cx="11" cy="11" r="7" /><Line x1="21" y1="21" x2="16.6" y2="16.6" /></Icon>
);
export const ChevronDown = (p: IconProps) => <Icon {...p}><Polyline points="6 9 12 15 18 9" /></Icon>;
export const ChevronRight = (p: IconProps) => <Icon {...p}><Polyline points="9 6 15 12 9 18" /></Icon>;
export const X = (p: IconProps) => (
  <Icon {...p}><Line x1="18" y1="6" x2="6" y2="18" /><Line x1="6" y1="6" x2="18" y2="18" /></Icon>
);
export const Filter = (p: IconProps) => <Icon {...p}><Polygon points="22 3 2 3 10 12.5 10 19 14 21 14 12.5 22 3" /></Icon>;
export const Candles = (p: IconProps) => (
  <Icon {...p}>
    <Line x1="7" y1="4" x2="7" y2="20" /><Rect x="5" y="8" width="4" height="7" rx="1" />
    <Line x1="17" y1="3" x2="17" y2="19" /><Rect x="15" y="6" width="4" height="9" rx="1" />
  </Icon>
);
export const LogOut = (p: IconProps) => (
  <Icon {...p}>
    <Path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><Polyline points="16 17 21 12 16 7" /><Line x1="21" y1="12" x2="9" y2="12" />
  </Icon>
);
export const TrendUp = (p: IconProps) => (
  <Icon {...p}><Polyline points="3 17 9 11 13 15 21 7" /><Polyline points="15 7 21 7 21 13" /></Icon>
);
/** Carteira: aba Carteira. */
export const Wallet = (p: IconProps) => (
  <Icon {...p}>
    <Rect x="3" y="6" width="18" height="14" rx="2.5" /><Path d="M3 10h18" /><Path d="M16 15h2" /><Path d="M6 6V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v1" />
  </Icon>
);
/** Balão de conversa: aba Assistente. */
export const Chat = (p: IconProps) => (
  <Icon {...p}>
    <Path d="M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.4-4.6A8 8 0 1 1 21 12z" />
  </Icon>
);
/** Pedra lapidada: aba Terras Raras. */
export const Gem = (p: IconProps) => (
  <Icon {...p}>
    <Polygon points="6 3 18 3 22 9 12 21 2 9 6 3" /><Polyline points="2 9 22 9" /><Polyline points="10 3 8 9 12 21 16 9 14 3" />
  </Icon>
);
export const ArrowLeft = (p: IconProps) => (
  <Icon {...p}><Line x1="19" y1="12" x2="5" y2="12" /><Polyline points="12 19 5 12 12 5" /></Icon>
);
export const Grid = (p: IconProps) => (
  <Icon {...p}>
    <Rect x="3" y="3" width="7" height="7" rx="1.5" /><Rect x="14" y="3" width="7" height="7" rx="1.5" />
    <Rect x="3" y="14" width="7" height="7" rx="1.5" /><Rect x="14" y="14" width="7" height="7" rx="1.5" />
  </Icon>
);

/**
 * Marca "Dois picos" com as cores do tema; withName mostra "Análise / de Ações".
 */
export function Logo({ size = 32, withName = false }: { size?: number; withName?: boolean }) {
  const p = usePalette();
  const mark = (
    <Svg width={size} height={size} viewBox="0 0 48 48">
      <Rect width="48" height="48" rx="13" fill={p.logoBg} />
      <Polyline
        points="8,36 17,14 23,28 31,10 40,36"
        fill="none"
        stroke={p.logoInk}
        strokeWidth={size <= 24 ? 5.5 : 4.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {size > 24 && <Line x1="12.5" y1="28" x2="20" y2="28" stroke={p.logoInk} strokeWidth="3.4" strokeLinecap="round" />}
      <Line x1="27.5" y1="26" x2="36" y2="26" stroke={p.logoAccent} strokeWidth="3.4" strokeLinecap="round" />
    </Svg>
  );
  if (!withName) return mark;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
      {mark}
      <View>
        <T size={15} w={600} style={{ letterSpacing: -0.15 }}>Análise</T>
        <T size={12} color="muted">de Ações</T>
      </View>
    </View>
  );
}
