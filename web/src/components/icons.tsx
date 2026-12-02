import type { ReactNode, SVGProps } from "react";

/**
 * Ícones do design system (docs/design/tema-escuro/icones): grade 24×24, traço 2,
 * pontas arredondadas, herdam a cor do texto. São decorativos (aria-hidden).
 */
type IconProps = Omit<SVGProps<SVGSVGElement>, "children"> & { size?: number; strokeWidth?: number };

function Icon({ size = 16, strokeWidth = 2, children, ...rest }: IconProps & { children: ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      {...rest}
    >
      {children}
    </svg>
  );
}

// alerta.svg
export const AlertCircle = (p: IconProps) => (
  <Icon {...p}><circle cx="12" cy="12" r="10" /><line x1="12" y1="8" x2="12" y2="12" /><line x1="12" y1="16" x2="12.01" y2="16" /></Icon>
);
// atencao.svg
export const AlertTriangle = (p: IconProps) => (
  <Icon {...p}>
    <path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" />
    <line x1="12" y1="9" x2="12" y2="13" /><line x1="12" y1="17" x2="12.01" y2="17" />
  </Icon>
);
// busca.svg
export const Search = (p: IconProps) => (
  <Icon {...p}><circle cx="11" cy="11" r="7" /><line x1="21" y1="21" x2="16.6" y2="16.6" /></Icon>
);
// calendario.svg
export const Calendar = (p: IconProps) => (
  <Icon {...p}>
    <rect x="3" y="4" width="18" height="18" rx="2" />
    <line x1="16" y1="2" x2="16" y2="6" /><line x1="8" y1="2" x2="8" y2="6" /><line x1="3" y1="10" x2="21" y2="10" />
  </Icon>
);
// check.svg
export const Check = (p: IconProps) => <Icon {...p}><polyline points="20 6 9 17 4 12" /></Icon>;
// chevron-baixo.svg
export const ChevronDown = (p: IconProps) => <Icon {...p}><polyline points="6 9 12 15 18 9" /></Icon>;
// chevron-direita.svg
export const ChevronRight = (p: IconProps) => <Icon {...p}><polyline points="9 6 15 12 9 18" /></Icon>;
// fechar.svg
export const X = (p: IconProps) => (
  <Icon {...p}><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></Icon>
);
// filtro.svg
export const Filter = (p: IconProps) => <Icon {...p}><polygon points="22 3 2 3 10 12.5 10 19 14 21 14 12.5 22 3" /></Icon>;
// grafico-velas.svg
export const Candles = (p: IconProps) => (
  <Icon {...p}>
    <line x1="7" y1="4" x2="7" y2="20" /><rect x="5" y="8" width="4" height="7" rx="1" />
    <line x1="17" y1="3" x2="17" y2="19" /><rect x="15" y="6" width="4" height="9" rx="1" />
  </Icon>
);
// relogio.svg
export const Clock = (p: IconProps) => (
  <Icon {...p}><circle cx="12" cy="12" r="9" /><polyline points="12 7 12 12 15 14" /></Icon>
);
// sair.svg
export const LogOut = (p: IconProps) => (
  <Icon {...p}>
    <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><polyline points="16 17 21 12 16 7" /><line x1="21" y1="12" x2="9" y2="12" />
  </Icon>
);
// tendencia-alta.svg
export const TrendUp = (p: IconProps) => (
  <Icon {...p}><polyline points="3 17 9 11 13 15 21 7" /><polyline points="15 7 21 7 21 13" /></Icon>
);
// tendencia-baixa.svg
export const TrendDown = (p: IconProps) => (
  <Icon {...p}><polyline points="3 7 9 13 13 9 21 17" /><polyline points="15 17 21 17 21 11" /></Icon>
);
// usuario.svg
export const User = (p: IconProps) => (
  <Icon {...p}><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></Icon>
);
// voltar.svg
export const ArrowLeft = (p: IconProps) => (
  <Icon {...p}><line x1="19" y1="12" x2="5" y2="12" /><polyline points="12 19 5 12 12 5" /></Icon>
);

/** Ícone dos estados vazios. */
export const ChartLine = Candles;

/**
 * Marca "Dois picos": traço de dois "A" que lembra um gráfico de alta, com a barra
 * do segundo A em verde. As cores vêm do tema (--logo-bg, --logo-ink, --logo-accent).
 */
export function Logo({ size = 32, withName = false }: { size?: number; withName?: boolean }) {
  const mark = (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden className="shrink-0">
      <rect width="48" height="48" rx="13" fill="var(--logo-bg)" />
      <polyline
        points="8,36 17,14 23,28 31,10 40,36"
        fill="none"
        stroke="var(--logo-ink)"
        strokeWidth={size <= 24 ? 5.5 : 4.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {size > 24 && (
        <line x1="12.5" y1="28" x2="20" y2="28" stroke="var(--logo-ink)" strokeWidth="3.4" strokeLinecap="round" />
      )}
      <line x1="27.5" y1="26" x2="36" y2="26" stroke="var(--logo-accent)" strokeWidth="3.4" strokeLinecap="round" />
    </svg>
  );
  if (!withName) return mark;
  return (
    <span className="inline-flex items-center gap-2.5">
      {mark}
      <span className="flex flex-col leading-[1.1]">
        <span className="text-[15px] font-semibold tracking-[-0.01em]">Análise</span>
        <span className="text-[12px] text-muted">de Ações</span>
      </span>
    </span>
  );
}
