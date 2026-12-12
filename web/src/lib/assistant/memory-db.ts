import "server-only";
import { sql } from "@/lib/db";

/**
 * Memória do assistente: só fatos que o usuário APROVOU (perfil, objetivo,
 * preferência, interesse). As conversas não são guardadas. Dado pessoal: toda
 * consulta filtra por user_id, que vem sempre da sessão. Nada é apagado:
 * revogar grava revoked_at e o motivo.
 */

export const MEMORY_TYPES = ["perfil", "objetivo", "preferencia", "interesse"] as const;
export type MemoryType = (typeof MEMORY_TYPES)[number];
export type Memory = { id: number; tipo: MemoryType; texto: string; criado_em: string };

export const MAX_ACTIVE = 40;
export const MAX_CHARS = 300;

export class MemoryError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

let schemaReady: Promise<void> | null = null;
/** Cria as tabelas na primeira vez (mesmo DDL de db/schema.sql; idempotente). */
function ensureSchema() {
  schemaReady ??= (async () => {
    await sql`CREATE TABLE IF NOT EXISTS assistant_memories (
      id BIGSERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id),
      tipo TEXT NOT NULL CHECK (tipo IN ('perfil', 'objetivo', 'preferencia', 'interesse')),
      texto TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      revoked_at TIMESTAMPTZ,
      revoke_reason TEXT
    )`;
    await sql`CREATE INDEX IF NOT EXISTS ix_assistant_memories_user ON assistant_memories (user_id) WHERE revoked_at IS NULL`;
    await sql`CREATE TABLE IF NOT EXISTS assistant_settings (
      user_id INTEGER PRIMARY KEY REFERENCES users(id),
      memory_enabled BOOLEAN NOT NULL DEFAULT false,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )`;
  })().catch((e) => {
    schemaReady = null;
    throw e;
  });
  return schemaReady;
}

/** Limpa o texto de um fato: uma linha, sem espaços repetidos, no máximo MAX_CHARS. */
export function cleanFact(v: unknown) {
  return String(v ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_CHARS);
}

export function isMemoryType(v: unknown): v is MemoryType {
  return typeof v === "string" && (MEMORY_TYPES as readonly string[]).includes(v);
}

export async function memoryEnabled(userId: number) {
  await ensureSchema();
  const rows = await sql`SELECT memory_enabled FROM assistant_settings WHERE user_id = ${userId}`;
  return rows[0]?.memory_enabled === true;
}

export async function setMemoryEnabled(userId: number, enabled: boolean) {
  await ensureSchema();
  await sql`INSERT INTO assistant_settings (user_id, memory_enabled) VALUES (${userId}, ${enabled})
    ON CONFLICT (user_id) DO UPDATE SET memory_enabled = ${enabled}, updated_at = now()`;
}

export async function listMemories(userId: number): Promise<Memory[]> {
  await ensureSchema();
  const rows = await sql`SELECT id, tipo, texto, created_at FROM assistant_memories
    WHERE user_id = ${userId} AND revoked_at IS NULL ORDER BY created_at, id LIMIT ${MAX_ACTIVE}`;
  return rows.map((r) => ({
    id: Number(r.id),
    tipo: r.tipo as MemoryType,
    texto: String(r.texto),
    criado_em: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at),
  }));
}

export async function addMemory(userId: number, tipo: unknown, texto: unknown): Promise<Memory> {
  if (!isMemoryType(tipo)) throw new MemoryError(400, "Tipo de memória inválido.");
  const clean = cleanFact(texto);
  if (clean.length < 3) throw new MemoryError(400, "Fato vazio.");
  if (!(await memoryEnabled(userId))) throw new MemoryError(409, "Ligue \"Usar memória\" antes de guardar fatos.");
  const current = await listMemories(userId);
  const same = current.find((m) => m.texto.toLowerCase() === clean.toLowerCase());
  if (same) return same;
  if (current.length >= MAX_ACTIVE) throw new MemoryError(409, `Limite de ${MAX_ACTIVE} fatos. Revogue algum antes.`);
  const rows = await sql`INSERT INTO assistant_memories (user_id, tipo, texto) VALUES (${userId}, ${tipo}, ${clean})
    RETURNING id, created_at`;
  const r = rows[0];
  return { id: Number(r.id), tipo, texto: clean, criado_em: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at) };
}

export async function revokeMemory(userId: number, id: number, reason: unknown) {
  await ensureSchema();
  const rows = await sql`UPDATE assistant_memories SET revoked_at = now(), revoke_reason = ${cleanFact(reason) || "revogado pelo usuário"}
    WHERE id = ${id} AND user_id = ${userId} AND revoked_at IS NULL RETURNING id`;
  if (rows.length === 0) throw new MemoryError(404, "Fato não encontrado.");
}

/** Memória que vai para a IA: só se estiver ligada. */
export async function memoriesForPrompt(userId: number): Promise<Memory[] | null> {
  if (!(await memoryEnabled(userId))) return null;
  return listMemories(userId);
}
