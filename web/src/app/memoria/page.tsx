import type { Metadata } from "next";
import { Suspense } from "react";
import { Header } from "@/components/header";
import { MemoryManager } from "@/components/memory-manager";
import { PageSkeleton } from "@/components/page-skeleton";
import { Disclaimer, PageHeading } from "@/components/ui";
import { listMemories, MAX_ACTIVE, memoryEnabled } from "@/lib/assistant/memory-db";
import { requireUser } from "@/lib/auth";
import { getLatestAnalyses } from "@/lib/db";
import { tradingStatus } from "@/lib/market";

export const metadata: Metadata = { title: "Memória do assistente · Análise de Ações" };

export default function MemoryPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Memory />
    </Suspense>
  );
}

async function Memory() {
  const user = await requireUser();
  const [enabled, memories, analyses] = await Promise.all([memoryEnabled(user.userId), listMemories(user.userId), getLatestAnalyses()]);
  return (
    <>
      <Header userName={user.name ?? user.email} stocks={analyses} status={tradingStatus()} />
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-5 px-4 py-8">
        <PageHeading title="Memória do assistente">
          O que o assistente sabe sobre você. Só entram fatos que você aprovou no cartão &quot;Guardar isto?&quot;; as conversas não são guardadas.
        </PageHeading>
        <MemoryManager initialEnabled={enabled} initialMemories={memories} limit={MAX_ACTIVE} />
        <Disclaimer>
          Com a memória ligada, os fatos guardados vão à IA (Groq) junto com cada pergunta. Revogar tira o fato das próximas respostas; ele fica só no histórico interno.
        </Disclaimer>
      </main>
    </>
  );
}
