"""
Fechamento diário do mercado, para o card "Fechamento do dia" do painel.

Junta o que os outros passos do dia já gravaram:
  - variação do dia de Ibovespa, IFIX, dólar, S&P 500 e Brent (market_daily);
  - maiores altas e quedas entre as ações acompanhadas (stock_daily, último pregão);
  - quantas ações o swing indicou na varredura do dia (swing_runs/swing_picks).
Depois pede à Groq um parágrafo curto em pt-BR escrito SÓ com esses números (a IA
não calcula nem recomenda). Sem Groq, grava um texto montado pelo próprio script.

Grava em market_close (um registro por pregão; rodar de novo atualiza o dia).

Uso:
    DATABASE_URL=... GROQ_API_KEY=... python b3/market_close.py [--dry-run]
"""
from __future__ import annotations

import json
import os
import sys
import time
from datetime import date
from pathlib import Path

import psycopg

ROOT = Path(__file__).resolve().parent.parent
SCHEMA_FILE = ROOT / "db" / "schema.sql"
MODELS = [m.strip() for m in os.environ.get(
    "GROQ_MODELS", "openai/gpt-oss-120b,openai/gpt-oss-20b").split(",") if m.strip()]

# Ordem de exibição. Símbolos gravados por b3/market_snapshot.py.
INDICES = [
    ("^BVSP", "Ibovespa"),
    ("IFIX.SA", "IFIX"),
    ("BRL=X", "Dólar"),
    ("^GSPC", "S&P 500"),
    ("BZ=F", "Brent"),
]

SYSTEM = (
    "Você escreve o fechamento diário do mercado para um app brasileiro de análise de ações. "
    "Escreva em português do Brasil, 3 a 4 frases curtas, tom jornalístico e neutro. "
    "Use SOMENTE os números recebidos, sem inventar causas, notícias ou números. "
    "Não recomende comprar nem vender. Porcentagens com vírgula e uma casa (ex.: +1,2%). "
    'Responda em JSON: {"texto": "..."}'
)


def _pct(v: float | None) -> str:
    if v is None:
        return "n/d"
    s = f"{v:+.1f}%".replace(".", ",")
    return s


def collect(cur) -> dict | None:
    indices = []
    for symbol, label in INDICES:
        cur.execute(
            "SELECT date, close FROM market_daily WHERE symbol = %s AND close IS NOT NULL ORDER BY date DESC LIMIT 2",
            (symbol,),
        )
        rows = cur.fetchall()
        if len(rows) < 2:
            continue
        (d, last), (_, prev) = rows
        indices.append({
            "simbolo": symbol, "nome": label, "data": d.isoformat(), "fechamento": round(last, 2),
            "variacao_pct": round((last / prev - 1) * 100, 2) if prev else None,
        })
    ibov = next((i for i in indices if i["simbolo"] == "^BVSP"), None)
    if not ibov:
        return None
    day = ibov["data"]

    cur.execute(
        """SELECT code, close, pct_chg FROM stock_daily
           WHERE date = %s AND pct_chg IS NOT NULL ORDER BY pct_chg DESC""",
        (day,),
    )
    stocks = [{"codigo": c, "preco": round(p, 2), "variacao_pct": round(v, 2)} for c, p, v in cur.fetchall()]
    altas = [s for s in stocks if s["variacao_pct"] > 0][:3]
    quedas = [s for s in reversed(stocks) if s["variacao_pct"] < 0][:3]

    cur.execute(
        """SELECT r.created_at::date, count(p.id) FILTER (WHERE p.selected)
           FROM swing_runs r LEFT JOIN swing_picks p ON p.run_id = r.id
           GROUP BY r.id ORDER BY r.created_at DESC LIMIT 1"""
    )
    sw = cur.fetchone()
    swing = sw[1] if sw and sw[0] and sw[0].isoformat() >= day else None

    return {
        "data": day,
        "indices": indices,
        "maiores_altas": altas,
        "maiores_quedas": quedas,
        "acoes_acompanhadas": len(stocks),
        "swing_indicacoes": swing,
    }


def fallback_text(d: dict) -> str:
    parts = [f"{i['nome']} {_pct(i['variacao_pct'])}" for i in d["indices"]]
    txt = f"Fechamento de {date.fromisoformat(d['data']).strftime('%d/%m')}: " + ", ".join(parts) + "."
    if d["maiores_altas"]:
        txt += " Destaques de alta: " + ", ".join(f"{s['codigo']} ({_pct(s['variacao_pct'])})" for s in d["maiores_altas"]) + "."
    if d["maiores_quedas"]:
        txt += " Maiores quedas: " + ", ".join(f"{s['codigo']} ({_pct(s['variacao_pct'])})" for s in d["maiores_quedas"]) + "."
    return txt


def ai_text(d: dict) -> tuple[str | None, str | None]:
    key = os.environ.get("GROQ_API_KEY", "").strip()
    if not key:
        return None, None
    from openai import APIStatusError, OpenAI, RateLimitError

    client = OpenAI(api_key=key, base_url="https://api.groq.com/openai/v1", timeout=90, max_retries=0)
    prompt = (
        "Números do pregão (variação do dia em %; 'maiores_altas' e 'maiores_quedas' são só entre as ações "
        "acompanhadas pelo app, não o mercado inteiro; S&P 500 pode ser parcial se a bolsa americana ainda não fechou): "
        + json.dumps(d, ensure_ascii=False)
    )
    for model in MODELS:
        for _ in range(2):
            try:
                resp = client.chat.completions.create(
                    model=model,
                    messages=[{"role": "system", "content": SYSTEM}, {"role": "user", "content": prompt}],
                    response_format={"type": "json_object"},
                    temperature=0.2,
                    max_completion_tokens=800,
                    extra_body={"reasoning_effort": "low"},
                )
                txt = (json.loads(resp.choices[0].message.content).get("texto") or "").strip()
                if txt:
                    return txt[:900], model
                break
            except RateLimitError:
                time.sleep(20)
            except (APIStatusError, json.JSONDecodeError) as e:
                print(f"  erro em {model}: {str(e)[:160]}")
                break
    return None, None


def main() -> int:
    url = os.environ.get("DATABASE_URL", "").strip()
    if not url:
        print("ERRO: defina a variável DATABASE_URL", file=sys.stderr)
        return 1
    dry = "--dry-run" in sys.argv
    with psycopg.connect(url) as conn, conn.cursor() as cur:
        if not dry:
            cur.execute(SCHEMA_FILE.read_text(encoding="utf-8"))
            conn.commit()
        d = collect(cur)
        if not d:
            print("Sem Ibovespa em market_daily: nada a fechar.")
            return 0
        texto, model = ai_text(d)
        if not texto:
            texto, model = fallback_text(d), None
        print(f"[fechamento] {d['data']} · {len(d['indices'])} índices · {d['acoes_acompanhadas']} ações · texto {'IA' if model else 'automático'}")
        print(texto)
        if dry:
            return 0
        cur.execute(
            """INSERT INTO market_close (date, data, texto, model, created_at)
               VALUES (%s, %s::jsonb, %s, %s, now())
               ON CONFLICT (date) DO UPDATE SET data = EXCLUDED.data, texto = EXCLUDED.texto,
                   model = EXCLUDED.model, created_at = now()""",
            (d["data"], json.dumps(d, ensure_ascii=False), texto, model),
        )
        conn.commit()
    return 0


if __name__ == "__main__":
    sys.exit(main())
