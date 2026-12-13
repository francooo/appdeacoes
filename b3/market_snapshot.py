"""Cotações diárias dos indicadores de mercado para o painel do app.

Baixa no Yahoo Finance o Ibovespa (^BVSP), o dólar comercial (BRL=X), o petróleo
Brent (BZ=F), o IFIX (IFIX.SA) e o S&P 500 (^GSPC) e grava os últimos pregões na tabela market_daily do Postgres.

Uso:
    DATABASE_URL=... python b3/market_snapshot.py
"""

from __future__ import annotations

import math
import os
import sys
from pathlib import Path

import pandas as pd
import psycopg
import yfinance as yf

ROOT = Path(__file__).resolve().parent.parent
SCHEMA_FILE = ROOT / "db" / "schema.sql"

SYMBOLS = {"^BVSP": "Ibovespa", "BRL=X": "Dólar", "BZ=F": "Brent", "IFIX.SA": "IFIX", "^GSPC": "S&P 500"}
KEEP_DAYS = 60


def _num(v) -> float | None:
    try:
        f = float(v)
    except (TypeError, ValueError):
        return None
    return None if math.isnan(f) or math.isinf(f) else f


def fetch(symbol: str) -> pd.DataFrame:
    df = yf.Ticker(symbol).history(period="3mo", interval="1d", auto_adjust=False)
    df = df.dropna(subset=["Close"])
    if df.empty:
        raise RuntimeError(f"Yahoo Finance sem dados para {symbol}")
    return df.tail(KEEP_DAYS)


def main() -> int:
    # Secrets colados com espaço ou quebra de linha no fim quebram a conexão.
    url = os.environ.get("DATABASE_URL", "").strip()
    if not url:
        print("ERRO: defina a variável DATABASE_URL", file=sys.stderr)
        return 1

    ok, failed = 0, []
    with psycopg.connect(url) as conn:
        with conn.cursor() as cur:
            cur.execute(SCHEMA_FILE.read_text(encoding="utf-8"))
        conn.commit()

        for symbol, label in SYMBOLS.items():
            try:
                df = fetch(symbol)
                rows = [
                    (symbol, ts.date(), _num(r["Open"]), _num(r["High"]), _num(r["Low"]),
                     _num(r["Close"]), _num(r["Volume"]))
                    for ts, r in df.iterrows()
                ]
                with conn.cursor() as cur:
                    cur.executemany(
                        """INSERT INTO market_daily (symbol, date, open, high, low, close, volume)
                           VALUES (%s,%s,%s,%s,%s,%s,%s)
                           ON CONFLICT (symbol, date) DO UPDATE SET open = EXCLUDED.open,
                               high = EXCLUDED.high, low = EXCLUDED.low, close = EXCLUDED.close,
                               volume = EXCLUDED.volume""",
                        rows,
                    )
                conn.commit()
                ok += 1
                last = rows[-1]
                print(f"{label} ({symbol}): {len(rows)} pregões, último {last[1]} = {last[5]:.2f}")
            except Exception as e:  # noqa: BLE001 - um indicador com erro não derruba os demais
                conn.rollback()
                failed.append(symbol)
                print(f"{label} ({symbol}) FALHOU: {str(e)[:200]}")

    print(f"Concluído: {ok} ok, {len(failed)} falharam {failed if failed else ''}")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
