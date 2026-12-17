import Link from "next/link";
import { logout } from "@/app/login/actions";
import { Logo } from "@/components/icons";
import { StatusDot } from "@/components/market-panel";
import { StockSearch, type SearchStock } from "@/components/stock-search";
import type { TradingStatus } from "@/lib/market";

const NAV = [
  { href: "/", label: "Painel" },
  { href: "/recomendacoes", label: "Recomendações" },
  { href: "/carteira", label: "Carteira" },
  { href: "/terras-raras", label: "Terras Raras" },
  { href: "/tesouro", label: "Tesouro" },
] as const;

/** Iniciais para o avatar: "Maria Souza" → MS; "usuario@exemplo.com" → US. */
function initials(name: string) {
  const base = name.includes("@") ? name.split("@")[0] : name;
  const words = base.split(/[\s._-]+/).filter(Boolean);
  const letters = words.length > 1 ? words[0][0] + words[1][0] : base.slice(0, 2);
  return letters.toUpperCase();
}

export function Header({
  userName,
  active,
  stocks,
  status,
}: {
  userName: string;
  active?: (typeof NAV)[number]["href"];
  stocks: SearchStock[];
  status: TradingStatus;
}) {
  return (
    <header className="border-b border-line bg-surface">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-5 gap-y-3 px-4 py-3">
        <Link href="/" aria-label="Análise de Ações: ir para o painel" className="shrink-0">
          <Logo size={32} withName />
        </Link>
        <nav aria-label="Principal" className="flex gap-1">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} aria-current={active === n.href ? "page" : undefined} className="nav-link">
              {n.label}
            </Link>
          ))}
        </nav>
        <StockSearch stocks={stocks} className="order-last w-full sm:order-none sm:w-[280px]" />
        <div className="ml-auto flex items-center gap-3">
          <StatusDot
            status={status}
            className="text-xs text-muted [&>span:last-child]:hidden sm:[&>span:last-child]:inline"
          />
          <Link
            href="/memoria"
            className="avatar"
            title={`${userName} · Memória do assistente`}
            aria-label={`Usuário: ${userName}. Abrir a memória do assistente`}
          >
            {initials(userName)}
          </Link>
          <form action={logout}>
            <button className="btn-ghost">Sair</button>
          </form>
        </div>
      </div>
    </header>
  );
}
