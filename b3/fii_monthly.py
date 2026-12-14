"""
Informe mensal dos FIIs (CVM Dados Abertos) → tabela fii_monthly no Postgres.

Fonte oficial e gratuita: https://dados.cvm.gov.br/dados/FII/DOC/INF_MENSAL/DADOS/
(um zip por ano, com os CSVs "geral" e "complemento"; latin-1, separador ";").

- A CVM não traz o código de negociação: ele sai do ISIN (BRXPMLCTF000 → XPML11).
- Um fundo pode reentregar o mês (Versao): fica a versão mais alta.
- Os percentuais da CVM vêm em fração (0,0046 = 0,46%); aqui são gravados em %.
- Carrega os últimos 13 meses de cada fundo (o histórico mais antigo fica); não grava
  endereço, telefone nem e-mail.

Uso: DATABASE_URL=... python b3/fii_monthly.py [--dry-run]
"""

from __future__ import annotations

import csv
import io
import os
import re
import sys
import urllib.request
import zipfile
from datetime import date

BASE = "https://dados.cvm.gov.br/dados/FII/DOC/INF_MENSAL/DADOS/inf_mensal_fii_{year}.zip"
ISIN_RE = re.compile(r"^BR([A-Z]{4})CTF")
KEEP_MONTHS = 13

DDL = """
CREATE TABLE IF NOT EXISTS fii_monthly (
    cnpj                  TEXT NOT NULL,
    ref_date              DATE NOT NULL,
    ticker                TEXT,
    nome                  TEXT,
    segmento              TEXT,
    mandato               TEXT,
    gestao                TEXT,
    administrador         TEXT,
    publico_alvo          TEXT,
    cotistas              INTEGER,
    patrimonio_liquido    DOUBLE PRECISION,
    cotas                 DOUBLE PRECISION,
    vp_cota               DOUBLE PRECISION,
    dy_mes_pct            DOUBLE PRECISION,
    rent_efetiva_mes_pct  DOUBLE PRECISION,
    rent_patrim_mes_pct   DOUBLE PRECISION,
    taxa_adm_pct          DOUBLE PRECISION,
    versao                INTEGER,
    loaded_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (cnpj, ref_date)
);
CREATE INDEX IF NOT EXISTS ix_fii_monthly_ticker ON fii_monthly (ticker, ref_date DESC);
"""


def _num(v: str | None) -> float | None:
    if v is None or v.strip() == "":
        return None
    try:
        return float(v.replace(",", "."))
    except ValueError:
        return None


def _pct(v: str | None) -> float | None:
    n = _num(v)
    return None if n is None else round(n * 100, 4)


def _download(year: int) -> zipfile.ZipFile | None:
    req = urllib.request.Request(BASE.format(year=year), headers={"User-Agent": "analise-de-acoes/1.0"})
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            return zipfile.ZipFile(io.BytesIO(r.read()))
    except Exception as e:  # ano ainda sem arquivo, CVM fora etc.
        print(f"[fii] {year}: sem arquivo ({e})")
        return None


def _rows(z: zipfile.ZipFile, kind: str):
    name = next((n for n in z.namelist() if f"_{kind}_" in n), None)
    if not name:
        return []
    text = z.read(name).decode("latin-1")
    return list(csv.DictReader(io.StringIO(text), delimiter=";"))


def collect(years: list[int]) -> list[dict]:
    """Junta 'geral' e 'complemento' por (CNPJ, mês), ficando com a versão mais alta."""
    merged: dict[tuple[str, str], dict] = {}
    for year in years:
        z = _download(year)
        if not z:
            continue
        geral = {(r["CNPJ_Fundo_Classe"], r["Data_Referencia"]): r for r in _rows(z, "geral")}
        for c in _rows(z, "complemento"):
            key = (c["CNPJ_Fundo_Classe"], c["Data_Referencia"])
            g = geral.get(key)
            if not g:
                continue
            versao = int(_num(c.get("Versao")) or 0)
            if key in merged and merged[key]["versao"] >= versao:
                continue
            m = ISIN_RE.match((g.get("Codigo_ISIN") or "").strip().upper())
            cotistas = _num(c.get("Total_Numero_Cotistas"))
            merged[key] = {
                "cnpj": key[0],
                "ref_date": key[1],
                "ticker": f"{m.group(1)}11" if m else None,
                "nome": (g.get("Nome_Fundo_Classe") or "").strip() or None,
                "segmento": (g.get("Segmento_Atuacao") or "").strip() or None,
                "mandato": (g.get("Mandato") or "").strip() or None,
                "gestao": (g.get("Tipo_Gestao") or "").strip() or None,
                "administrador": (g.get("Nome_Administrador") or "").strip() or None,
                "publico_alvo": (g.get("Publico_Alvo") or "").strip() or None,
                "cotistas": int(cotistas) if cotistas is not None else None,
                "patrimonio_liquido": _num(c.get("Patrimonio_Liquido")),
                "cotas": _num(c.get("Cotas_Emitidas")),
                "vp_cota": _num(c.get("Valor_Patrimonial_Cotas")),
                "dy_mes_pct": _pct(c.get("Percentual_Dividend_Yield_Mes")),
                "rent_efetiva_mes_pct": _pct(c.get("Percentual_Rentabilidade_Efetiva_Mes")),
                "rent_patrim_mes_pct": _pct(c.get("Percentual_Rentabilidade_Patrimonial_Mes")),
                "taxa_adm_pct": _pct(c.get("Percentual_Despesas_Taxa_Administracao")),
                "versao": versao,
            }
    # Últimos KEEP_MONTHS meses de cada fundo.
    by_fund: dict[str, list[dict]] = {}
    for r in merged.values():
        by_fund.setdefault(r["cnpj"], []).append(r)
    out: list[dict] = []
    for rows in by_fund.values():
        rows.sort(key=lambda r: r["ref_date"], reverse=True)
        out.extend(rows[:KEEP_MONTHS])
    return out


COLS = [
    "cnpj", "ref_date", "ticker", "nome", "segmento", "mandato", "gestao", "administrador", "publico_alvo",
    "cotistas", "patrimonio_liquido", "cotas", "vp_cota", "dy_mes_pct", "rent_efetiva_mes_pct",
    "rent_patrim_mes_pct", "taxa_adm_pct", "versao",
]


def save(rows: list[dict]) -> None:
    import psycopg

    # O secret do GitHub tem quebra de linha no fim; sem o strip a conexão falha
    # com 'invalid channel_binding value: "require\n"' (mesmo padrão dos outros scripts).
    url = os.environ.get("DATABASE_URL", "").strip()
    if not url:
        sys.exit("DATABASE_URL ausente.")
    placeholders = ", ".join(["%s"] * len(COLS))
    updates = ", ".join(f"{c} = EXCLUDED.{c}" for c in COLS if c not in ("cnpj", "ref_date"))
    with psycopg.connect(url) as conn, conn.cursor() as cur:
        cur.execute(DDL)
        cur.executemany(
            f"INSERT INTO fii_monthly ({', '.join(COLS)}) VALUES ({placeholders}) "
            f"ON CONFLICT (cnpj, ref_date) DO UPDATE SET {updates}, loaded_at = now() "
            f"WHERE fii_monthly.versao IS NULL OR EXCLUDED.versao >= fii_monthly.versao",
            [tuple(r[c] for c in COLS) for r in rows],
        )
        conn.commit()


def main() -> None:
    year = date.today().year
    rows = collect([year - 1, year])
    with_ticker = sum(1 for r in rows if r["ticker"])
    funds = len({r["cnpj"] for r in rows})
    print(f"[fii] {len(rows)} linhas, {funds} fundos, {with_ticker} linhas com código de negociação")
    if not rows:
        sys.exit("Nada carregado da CVM.")
    if "--dry-run" in sys.argv:
        sample = sorted((r for r in rows if r["ticker"] == "XPML11"), key=lambda r: r["ref_date"])[-3:]
        for r in sample:
            print(r)
        return
    save(rows)
    print("[fii] gravado em fii_monthly")


if __name__ == "__main__":
    main()
