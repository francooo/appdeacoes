"""
Trava da análise diária: decide se o workflow precisa rodar.

O GitHub atrasa as execuções agendadas (já passou de 12 horas), então o workflow
tem vários horários. Esta trava evita repetir a análise de um pregão que já foi
analisado, o que gastaria chamadas da Groq à toa.

Regra:
  - último pregão = data do último candle diário do Ibovespa no Yahoo
    (funciona com feriados: em feriado o último pregão continua sendo o anterior);
  - antes das 17:15 de Brasília, um candle de hoje ainda é do pregão aberto:
    nesse caso o último pregão FECHADO é o anterior;
  - se a última varredura do swing já usou esse pregão (metrics.date), não roda.

Grava `run=true|false` e `session=AAAA-MM-DD` em $GITHUB_OUTPUT.
Em dúvida (Yahoo ou banco fora do ar), roda: melhor repetir do que pular um dia.
"""
from __future__ import annotations

import datetime as dt
import os
import sys
from zoneinfo import ZoneInfo

BRT = ZoneInfo("America/Sao_Paulo")
CLOSE_DONE = dt.time(17, 15)


def last_closed_session(now: dt.datetime) -> dt.date | None:
    import yfinance as yf

    hist = yf.Ticker("^BVSP").history(period="10d", interval="1d")
    if hist.empty:
        return None
    dates = sorted({d.date() for d in hist.index})
    if dates[-1] == now.date() and now.time() < CLOSE_DONE:
        dates = dates[:-1]  # pregão de hoje ainda não fechou
    return dates[-1] if dates else None


def last_analyzed_session() -> dt.date | None:
    import psycopg

    with psycopg.connect(os.environ["DATABASE_URL"].strip()) as conn, conn.cursor() as cur:
        cur.execute(
            """SELECT max((p.metrics->>'date')::date)
               FROM swing_picks p
               WHERE p.run_id = (SELECT id FROM swing_runs ORDER BY created_at DESC LIMIT 1)"""
        )
        row = cur.fetchone()
        return row[0] if row else None


def output(run: bool, session: dt.date | None, why: str) -> int:
    print(f"{'RODAR' if run else 'PULAR'}: {why}")
    path = os.environ.get("GITHUB_OUTPUT")
    if path:
        with open(path, "a", encoding="utf-8") as f:
            f.write(f"run={'true' if run else 'false'}\n")
            f.write(f"session={session.isoformat() if session else ''}\n")
    return 0


def main() -> int:
    if os.environ.get("FORCE", "").lower() == "true":
        return output(True, None, "execução forçada à mão")
    now = dt.datetime.now(BRT)
    try:
        session = last_closed_session(now)
    except Exception as e:  # noqa: BLE001
        return output(True, None, f"Yahoo indisponível ({str(e)[:80]}); rodando por segurança")
    if session is None:
        return output(True, None, "sem dados do Ibovespa; rodando por segurança")
    try:
        done = last_analyzed_session()
    except Exception as e:  # noqa: BLE001
        return output(True, session, f"banco indisponível ({str(e)[:80]}); rodando por segurança")
    if done is not None and done >= session:
        return output(False, session, f"pregão de {session:%d/%m} já analisado (varredura de {done:%d/%m})")
    return output(True, session, f"pregão de {session:%d/%m} ainda não analisado (última varredura: {done or 'nenhuma'})")


if __name__ == "__main__":
    sys.exit(main())
