"""
Perfil das empresas do swing trade, para o modal "Sobre a empresa".

Para cada ação da última varredura (swing_picks) sem perfil ou com perfil de mais
de 7 dias:
  1. busca no Yahoo Finance setor, descrição e fundamentos;
  2. pede à Groq um resumo em pt-BR (o que a empresa faz e 3 a 5 pontos), escrito
     só com a descrição e os números do Yahoo;
  3. grava em company_profiles (um registro por ação).

Uso:
    python b3/company_profiles.py              # ações da última varredura
    python b3/company_profiles.py EMBJ3 SLCE3  # ações específicas (força renovar)

Falha em uma ação não derruba as outras. Só dados públicos de empresas.
"""
from __future__ import annotations

import json
import math
import os
import sys
import time
from pathlib import Path

import psycopg
import yfinance as yf
from openai import APIStatusError, OpenAI, RateLimitError

ROOT = Path(__file__).resolve().parent.parent
SCHEMA_FILE = ROOT / "db" / "schema.sql"
MAX_AGE_DAYS = int(os.environ.get("PROFILE_MAX_AGE_DAYS", 7))
PAUSE_SECONDS = float(os.environ.get("PROFILE_PAUSE_SECONDS", 4))
MODELS = [m.strip() for m in os.environ.get(
    "GROQ_MODELS", "openai/gpt-oss-120b,openai/gpt-oss-20b").split(",") if m.strip()]


def _num(v) -> float | None:
    try:
        f = float(v)
    except (TypeError, ValueError):
        return None
    return None if math.isnan(f) or math.isinf(f) else f


def _r(v, nd=2):
    v = _num(v)
    return None if v is None else round(v, nd)


def fetch_info(code: str) -> dict | None:
    """Campos do Yahoo usados no modal. Percentuais já em % (ROE, margem, DY)."""
    try:
        info = yf.Ticker(f"{code}.SA").info or {}
    except Exception as e:  # noqa: BLE001
        print(f"  {code}: Yahoo falhou ({str(e)[:100]})")
        return None
    if not (info.get("longName") or info.get("shortName")):
        return None
    pct = lambda v: _r(_num(v) * 100, 1) if _num(v) is not None else None  # noqa: E731
    dte = _num(info.get("debtToEquity"))
    return {
        "name": info.get("longName") or info.get("shortName"),
        "sector": info.get("sector"),
        "industry": info.get("industry"),
        "description": (info.get("longBusinessSummary") or "").strip() or None,
        "website": info.get("website"),
        "employees": info.get("fullTimeEmployees"),
        "city": info.get("city"),
        "state": info.get("state"),
        "market_cap": _num(info.get("marketCap")),
        "pe": _r(info.get("trailingPE")),
        "pb": _r(info.get("priceToBook")),
        "roe": pct(info.get("returnOnEquity")),
        "net_margin": pct(info.get("profitMargins")),
        "dividend_yield": _r(info.get("dividendYield")),  # o Yahoo já entrega em %
        "debt_to_equity": _r(dte / 100) if dte is not None else None,  # Yahoo: em %; aqui em vezes
        "revenue_growth": pct(info.get("revenueGrowth")),
        "recommendation": info.get("recommendationKey"),
        "analysts": info.get("numberOfAnalystOpinions"),
        "target_mean": _r(info.get("targetMeanPrice")),
        "currency": info.get("currency") or "BRL",
    }


SYSTEM = """Você explica empresas da B3 para um investidor pessoa física, em português do Brasil.
Use SOMENTE a descrição e os números fornecidos. Não invente fatos, datas, produtos ou números.
Não faça recomendação de compra ou venda. Seja objetivo e concreto.
Responda só com JSON:
{"setor": "setor e indústria em português, curto, ex.: Indústria · Aeroespacial e defesa",
 "o_que_faz": "2 a 3 frases: o que a empresa vende, para quem e onde atua",
 "pontos": ["3 a 5 itens curtos com os pontos principais do negócio e dos números, ex.: porte, rentabilidade, dívida, dividendos, dependência de commodity ou de um mercado"]}"""


def summarize(client: OpenAI, code: str, info: dict) -> dict | None:
    if not info.get("description"):
        return None
    nums = {k: info[k] for k in ("market_cap", "pe", "pb", "roe", "net_margin", "dividend_yield",
                                 "debt_to_equity", "revenue_growth", "recommendation", "target_mean")
            if info.get(k) is not None}
    prompt = "\n".join([
        f"Ação {code} · {info['name']} · setor {info.get('sector') or 'n/d'} / {info.get('industry') or 'n/d'}",
        f"Descrição (Yahoo Finance, em inglês): {info['description'][:3000]}",
        "Números (ROE, margem e dividend yield em %; revenue_growth = receita do último trimestre contra o mesmo trimestre do ano anterior, em %, NÃO é taxa anual; dívida/patrimônio em vezes; valor de mercado em R$): "
        + json.dumps(nums, ensure_ascii=False),
    ])
    for model in MODELS:
        for _ in range(3):
            try:
                resp = client.chat.completions.create(
                    model=model,
                    messages=[{"role": "system", "content": SYSTEM}, {"role": "user", "content": prompt}],
                    response_format={"type": "json_object"},
                    temperature=0.2,
                    max_completion_tokens=1500,
                    extra_body={"reasoning_effort": "low"},
                )
                data = json.loads(resp.choices[0].message.content)
                what = (data.get("o_que_faz") or "").strip()
                points = [p.strip() for p in (data.get("pontos") or []) if isinstance(p, str) and p.strip()][:5]
                if not what:
                    return None
                sector = (data.get("setor") or "").strip()[:80] or None
                return {"setor": sector, "o_que_faz": what, "pontos": points, "model": model}
            except RateLimitError as e:
                wait = float(e.response.headers.get("retry-after", 20)) if e.response is not None else 20
                print(f"    limite da Groq em {model}; aguardando {wait:.0f}s…")
                time.sleep(min(wait, 60) + 1)
            except (APIStatusError, json.JSONDecodeError) as e:
                print(f"    erro em {model}: {str(e)[:160]}")
                break
    return None


def main() -> int:
    for var in ("GROQ_API_KEY", "DATABASE_URL"):
        os.environ[var] = os.environ.get(var, "").strip()
        if not os.environ[var]:
            print(f"ERRO: defina a variável {var}", file=sys.stderr)
            return 1
    forced = [c.strip().upper().removesuffix(".SA") for c in sys.argv[1:] if c.strip()]
    client = OpenAI(api_key=os.environ["GROQ_API_KEY"], base_url="https://api.groq.com/openai/v1",
                    timeout=120, max_retries=0)

    with psycopg.connect(os.environ["DATABASE_URL"]) as conn, conn.cursor() as cur:
        cur.execute(SCHEMA_FILE.read_text(encoding="utf-8"))
        if forced:
            codes = forced
        else:
            cur.execute(
                """SELECT p.code FROM swing_picks p
                   LEFT JOIN company_profiles c ON c.code = p.code
                   WHERE p.run_id = (SELECT id FROM swing_runs ORDER BY created_at DESC LIMIT 1)
                     AND (c.code IS NULL OR c.updated_at < now() - make_interval(days => %s))
                   ORDER BY p.rank""",
                (MAX_AGE_DAYS,),
            )
            codes = [r[0] for r in cur.fetchall()]
        conn.commit()
        print(f"{len(codes)} perfis para gerar")

        ok = 0
        for i, code in enumerate(codes):
            info = fetch_info(code)
            if not info:
                print(f"[{i + 1}/{len(codes)}] {code}: sem dados no Yahoo")
                continue
            summary = summarize(client, code, info)
            cur.execute(
                """INSERT INTO company_profiles (code, updated_at, info, summary)
                   VALUES (%s, now(), %s::jsonb, %s::jsonb)
                   ON CONFLICT (code) DO UPDATE
                   SET updated_at = now(), info = EXCLUDED.info,
                       summary = COALESCE(EXCLUDED.summary, company_profiles.summary)""",
                (code, json.dumps(info, ensure_ascii=False), json.dumps(summary, ensure_ascii=False) if summary else None),
            )
            conn.commit()
            ok += 1
            print(f"[{i + 1}/{len(codes)}] {code}: {info['name']} · resumo {'ok' if summary else 'sem resumo'}")
            if i + 1 < len(codes):
                time.sleep(PAUSE_SECONDS)
        print(f"{ok} perfis gravados")
    return 0


if __name__ == "__main__":
    sys.exit(main())
