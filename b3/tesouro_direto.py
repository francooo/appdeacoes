"""
Taxas e preços do Tesouro Direto, para a página "Tesouro Direto" e o assistente.

Fonte oficial e gratuita: Tesouro Transparente (CKAN), arquivo PrecoTaxaTesouroDireto.csv
com o histórico de todos os títulos (taxa e PU de compra e de venda da manhã). É
atualizado todo dia útil com o dia anterior. O JSON do site do Tesouro responde 403
para robôs, por isso não é usado.

Grava em tesouro_daily (tipo, vencimento, data). Na primeira carga (tabela vazia)
grava 400 dias; depois, só os últimos 15 (o que já existe é atualizado, nada é apagado).

Uso:
    DATABASE_URL=... python b3/tesouro_direto.py [--dry-run] [--full]
"""
from __future__ import annotations

import csv
import io
import os
import sys
import urllib.request
from datetime import date, datetime, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SCHEMA_FILE = ROOT / "db" / "schema.sql"
URL = ("https://www.tesourotransparente.gov.br/ckan/dataset/df56aa42-484a-4a59-8184-7676580c81e3/"
       "resource/796d2059-14e9-44e3-80c9-2d9e30b405c1/download/PrecoTaxaTesouroDireto.csv")
FULL_DAYS = 400
RECENT_DAYS = 15


def _d(s: str) -> date:
    return datetime.strptime(s.strip(), "%d/%m/%Y").date()


def _n(s: str) -> float | None:
    s = (s or "").strip().replace(".", "").replace(",", ".")
    try:
        return float(s)
    except ValueError:
        return None


def download() -> str:
    req = urllib.request.Request(URL, headers={"User-Agent": "appdeacoes-tesouro/1.0"})
    with urllib.request.urlopen(req, timeout=120) as r:
        raw = r.read()
    for enc in ("utf-8-sig", "latin-1"):
        try:
            return raw.decode(enc)
        except UnicodeDecodeError:
            continue
    raise RuntimeError("CSV do Tesouro em codificação desconhecida")


def parse(text: str, since: date) -> list[tuple]:
    rows = []
    reader = csv.reader(io.StringIO(text), delimiter=";")
    header = next(reader, None)
    if not header or "Tipo Titulo" not in header[0]:
        raise RuntimeError(f"Cabeçalho inesperado no CSV do Tesouro: {header}")
    for r in reader:
        if len(r) < 8:
            continue
        try:
            base = _d(r[2])
        except ValueError:
            continue
        if base < since:
            continue
        rows.append((r[0].strip(), _d(r[1]), base, _n(r[3]), _n(r[4]), _n(r[5]), _n(r[6])))
    return rows


def main() -> int:
    dry = "--dry-run" in sys.argv
    url = os.environ.get("DATABASE_URL", "").strip()
    if not dry and not url:
        print("ERRO: defina a variável DATABASE_URL", file=sys.stderr)
        return 1

    text = download()
    full = "--full" in sys.argv
    conn = None
    if not dry:
        import psycopg

        conn = psycopg.connect(url)
        with conn.cursor() as cur:
            cur.execute(SCHEMA_FILE.read_text(encoding="utf-8"))
            cur.execute("SELECT count(*) FROM tesouro_daily")
            full = full or cur.fetchone()[0] == 0
        conn.commit()

    since = date.today() - timedelta(days=FULL_DAYS if full or dry else RECENT_DAYS)
    rows = parse(text, since)
    if not rows:
        print("Nada no período: CSV vazio ou desatualizado.")
        return 1
    last = max(r[2] for r in rows)
    latest = sorted((r for r in rows if r[2] == last), key=lambda r: (r[0], r[1]))
    print(f"[tesouro] {len(rows)} linhas desde {since}, último dia {last}, {len(latest)} títulos nesse dia")

    if dry:
        for r in latest[:8]:
            print("  ", r[0], r[1], "taxa compra", r[3], "PU compra", r[5])
        return 0

    with conn, conn.cursor() as cur:
        cur.executemany(
            """INSERT INTO tesouro_daily (tipo, vencimento, data, taxa_compra, taxa_venda, pu_compra, pu_venda)
               VALUES (%s, %s, %s, %s, %s, %s, %s)
               ON CONFLICT (tipo, vencimento, data) DO UPDATE SET
                 taxa_compra = EXCLUDED.taxa_compra, taxa_venda = EXCLUDED.taxa_venda,
                 pu_compra = EXCLUDED.pu_compra, pu_venda = EXCLUDED.pu_venda""",
            rows,
        )
    print("[tesouro] gravado em tesouro_daily")
    return 0


if __name__ == "__main__":
    sys.exit(main())
