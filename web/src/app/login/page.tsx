import type { Metadata } from "next";
import { Suspense } from "react";
import { Logo } from "@/components/icons";
import { LoginForm } from "./login-form";
import { MarketToday } from "./market-today";

export const metadata: Metadata = { title: "Entrar · Análise de Ações" };

export default function LoginPage() {
  return (
    <main className="grid min-h-screen lg:grid-cols-2">
      {/* Metade esquerda: formulário */}
      <div className="flex flex-col gap-10 px-6 py-8 sm:px-12">
        <Logo size={40} withName />
        <div className="mx-auto flex w-full max-w-[380px] flex-1 flex-col justify-center gap-6">
          <div>
            <h1 className="page-title">Entrar</h1>
            <p className="mt-2 text-sm text-muted">Acesse o painel do dia com as análises das suas ações.</p>
          </div>
          <LoginForm />
        </div>
        <p className="text-xs text-muted">Acesso restrito. Usuários são criados pelo administrador.</p>
      </div>

      {/* Metade direita: mercado de hoje (some se ainda não há dados) */}
      <aside aria-label="Mercado de hoje" className="border-t border-line bg-surface px-6 py-8 sm:px-12 lg:border-t-0 lg:border-l">
        <Suspense fallback={<div className="skeleton h-80" aria-busy="true" aria-label="Carregando" />}>
          <MarketToday />
        </Suspense>
      </aside>
    </main>
  );
}
