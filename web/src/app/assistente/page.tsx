import type { Metadata } from "next";
import { Suspense } from "react";
import { AssistantChat } from "@/components/assistant-chat";
import { Header } from "@/components/header";
import { PageSkeleton } from "@/components/page-skeleton";
import { PageHeading } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getLatestAnalyses } from "@/lib/db";
import { tradingStatus } from "@/lib/market";

export const metadata: Metadata = { title: "Assistente · Análise de Ações" };

export default function AssistantPage(props: PageProps<"/assistente">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Assistant searchParams={props.searchParams} />
    </Suspense>
  );
}

async function Assistant({ searchParams }: { searchParams: PageProps<"/assistente">["searchParams"] }) {
  const user = await requireUser();
  const sp = await searchParams;
  const raw = Array.isArray(sp.codigo) ? sp.codigo[0] : sp.codigo;
  const code = raw && /^[A-Za-z0-9]{4,7}$/.test(raw) ? raw.toUpperCase() : undefined;
  const analyses = await getLatestAnalyses();
  const status = tradingStatus();
  return (
    <>
      <Header userName={user.name ?? user.email} active="/assistente" stocks={analyses} status={status} />
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-5 px-4 py-8">
        <PageHeading title="Assistente">
          Pergunte sobre uma ação. Informe o preço que você está vendo e ele confere o gatilho e a zona de entrada com
          o plano do swing.
        </PageHeading>
        <AssistantChat key={code ?? "livre"} initialCode={code} />
      </main>
    </>
  );
}
