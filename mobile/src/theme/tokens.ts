/**
 * Tokens do design system (mesmos valores de web/src/app/globals.css).
 * Escuro é o tema do pacote docs/design/tema-escuro; claro é a adaptação da web.
 */

export type Palette = {
  background: string;
  foreground: string;
  surface: string;
  surface2: string;
  line: string;
  muted: string;
  placeholder: string;
  pos: string;
  neg: string;
  amb: string;
  tone: Record<ToneKey, { bg: string; fg: string }>;
  chartClose: string;
  chartMa5: string;
  chartMa20: string;
  chartTrack: string;
  focus: string;
  logoBg: string;
  logoInk: string;
  logoAccent: string;
  brand: string;
  brandPressed: string;
};

export type ToneKey = "su" | "up" | "ne" | "dn";

export const dark: Palette = {
  background: "#0e1218",
  foreground: "#e7eaef",
  surface: "#151a22",
  surface2: "#1d232d",
  line: "#29313d",
  muted: "#98a3b3",
  placeholder: "#7d889a",
  pos: "#47d19b",
  neg: "#f47c7c",
  amb: "#f2b552",
  tone: {
    su: { bg: "#10b981", fg: "#47d19b" },
    up: { bg: "#34d399", fg: "#86e3be" },
    ne: { bg: "#f59e0b", fg: "#f2b552" },
    dn: { bg: "#ef4444", fg: "#f47c7c" },
  },
  chartClose: "#e7eaef",
  chartMa5: "#6fa8ff",
  chartMa20: "#f2b552",
  chartTrack: "#3a4659",
  focus: "#7fb3ff",
  logoBg: "#e7eaef",
  logoInk: "#0e1218",
  logoAccent: "#059669",
  brand: "#059669",
  brandPressed: "#047857",
};

export const light: Palette = {
  background: "#f7f8fa",
  foreground: "#14171c",
  surface: "#ffffff",
  surface2: "#eef0f3",
  line: "#e2e5ea",
  muted: "#5d6673",
  placeholder: "#7d889a",
  pos: "#047857",
  neg: "#c81e1e",
  amb: "#b45309",
  tone: {
    su: { bg: "#059669", fg: "#047857" },
    up: { bg: "#10b981", fg: "#047857" },
    ne: { bg: "#d97706", fg: "#b45309" },
    dn: { bg: "#dc2626", fg: "#c81e1e" },
  },
  chartClose: "#14171c",
  chartMa5: "#2563eb",
  chartMa20: "#b45309",
  chartTrack: "#c9d0da",
  focus: "#2563eb",
  logoBg: "#14171c",
  logoInk: "#ffffff",
  logoAccent: "#47d19b",
  brand: "#059669",
  brandPressed: "#047857",
};

export const radius = { card: 14, input: 10, level: 10, nav: 8, badge: 8, badgeLg: 12, chip: 6, pill: 999 };

/** Famílias carregadas em app/_layout.tsx (@expo-google-fonts/geist e geist-mono). */
export const fonts = {
  sans: { 400: "Geist_400Regular", 500: "Geist_500Medium", 600: "Geist_600SemiBold", 700: "Geist_700Bold" },
  mono: { 400: "GeistMono_400Regular", 500: "GeistMono_500Medium", 600: "GeistMono_600SemiBold", 700: "GeistMono_700Bold" },
} as const;

export type Weight = 400 | 500 | 600 | 700;

/** "#rrggbb" + opacidade → "rgba(...)" (equivale ao color-mix da web). */
export function alpha(hex: string, a: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}
