"""Swing de FIIs: filtro de qualidade (CVM + Yahoo) + a mesma análise técnica do swing de ações.

1. Universo: último informe mensal da CVM (tabela fii_monthly) de cada fundo com código
   XXXX11, público "investidores em geral", patrimônio >= R$ 300 mi e >= 5 mil cotistas.
2. Yahoo (1 ano, com proventos): preço, liquidez, P/VP, DY 12m e número de pagamentos.
3. Filtro de qualidade obrigatório (QUALITY abaixo): liquidez, P/VP, DY, constância dos
   pagamentos e VP/cota que não encolheu. Quem não passa fica fora do ranking.
4. Nota técnica do swing de ações (evaluate em swing_screener.py) sobre o histórico
   ajustado por proventos (a data-ex não vira "queda"), contra o IFIX (ETF XFIX11) e com limite de
   "esticado" menor. Bônus fundamentalista de até 20 pontos. Plano: stop e alvos 2R/3R.
5. As melhores (FII_SWING_TOP_N) são avaliadas pela IA (Groq) com notícias recentes.
6. Grava em fii_swing_runs / fii_swing_picks (separadas do swing de ações).

Uso:
    DATABASE_URL=... GROQ_API_KEY=... python b3/fii_swing.py [--dry-run]
    --dry-run: só lê o banco e o Yahoo, mostra o ranking e não chama a IA nem grava.
"""

from __future__ import annotations

import json
import os
import statistics
import sys
import time
import urllib.request
from datetime import timedelta
from pathlib import Path

import pandas as pd
import psycopg
import yfinance as yf

sys.path.insert(0, str(Path(__file__).resolve().parent))
from swing_screener import MODELS, _num, _r, evaluate, news_for  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
SCHEMA_FILE = ROOT / "db" / "schema.sql"

# O índice IFIX.SA no Yahoo só traz o último dia; o ETF XFIX11 replica o IFIX e tem histórico.
BENCH = "XFIX11.SA"
MIN_PL = 300e6
MIN_COTISTAS = 5_000
KEEP = 30
TOP_N = int(os.environ.get("FII_SWING_TOP_N", 6))
MIN_SCORE_FOR_AI = int(os.environ.get("FII_SWING_MIN_SCORE", 55))
PAUSE_SECONDS = float(os.environ.get("SWING_PAUSE_SECONDS", 15))

# Filtro de qualidade (todos obrigatórios).
QUALITY = {
    "min_fin_volume": 1e6,  # R$ médio/dia em 20 pregões
    "pvp_min": 0.70,  # abaixo disso o mercado costuma enxergar problema no fundo
    "pvp_max": 1.15,  # acima disso está caro em relação ao patrimônio
    "dy_min": 8.0,  # % em 12 meses sobre o preço
    "dy_max": 20.0,  # acima disso costuma ser pagamento não recorrente
    "min_pagamentos": 10,  # em 12 meses
    "vp_queda_max": -10.0,  # % do VP/cota em ~12 meses
}
STRETCH = 0.04  # FII oscila pouco: 4% acima da MM20 já é esticado


# ----------------------------------------------------------------------------- dados

def universe(cur) -> dict[str, dict]:
    """Último informe de cada fundo elegível, com o VP/cota de ~12 meses antes."""
    cur.execute(
        """WITH l AS (
               SELECT DISTINCT ON (cnpj) * FROM fii_monthly ORDER BY cnpj, ref_date DESC
           ), old AS (
               SELECT DISTINCT ON (f.cnpj) f.cnpj, f.vp_cota
               FROM fii_monthly f JOIN l ON l.cnpj = f.cnpj
               WHERE f.ref_date <= l.ref_date - INTERVAL '11 months'
               ORDER BY f.cnpj, f.ref_date DESC
           )
           SELECT l.ticker, l.nome, l.segmento, l.mandato, l.gestao, l.cotistas,
                  l.patrimonio_liquido, l.vp_cota, l.taxa_adm_pct, l.ref_date, old.vp_cota AS vp_12m
           FROM l LEFT JOIN old ON old.cnpj = l.cnpj
           WHERE l.ticker ~ '^[A-Z]{4}11$'
             AND l.publico_alvo = 'INVESTIDORES EM GERAL'
             AND l.patrimonio_liquido >= %s AND l.cotistas >= %s AND l.vp_cota > 0""",
        (MIN_PL, MIN_COTISTAS),
    )
    cols = [d.name for d in cur.description]
    out: dict[str, dict] = {}
    for row in cur.fetchall():
        r = dict(zip(cols, row))
        # Dois fundos com o mesmo código (incorporação): fica o de maior patrimônio.
        if r["ticker"] not in out or (r["patrimonio_liquido"] or 0) > (out[r["ticker"]]["patrimonio_liquido"] or 0):
            out[r["ticker"]] = r
    return out


def download(codes: list[str]):
    """Histórico ajustado por proventos (para a análise técnica), preço real e proventos."""
    raw = yf.download([f"{c}.SA" for c in codes] + [BENCH], period="1y", interval="1d", group_by="ticker",
                      auto_adjust=False, actions=True, threads=True, progress=False)
    frames: dict[str, pd.DataFrame] = {}
    divs: dict[str, pd.Series] = {}
    for c in codes:
        try:
            df = raw[f"{c}.SA"].dropna(subset=["Close"])
        except KeyError:
            continue
        if len(df) < 120:
            continue
        factor = (df["Adj Close"] / df["Close"]).fillna(1.0)
        adj = pd.DataFrame({
            "Open": df["Open"] * factor, "High": df["High"] * factor, "Low": df["Low"] * factor,
            "Close": df["Adj Close"], "Volume": df["Volume"],
        })
        frames[c] = adj
        d = df["Dividends"] if "Dividends" in df else pd.Series(dtype=float)
        divs[c] = d[d > 0]
    bench = None
    try:
        bench = raw[BENCH]["Adj Close"].dropna()
    except KeyError:
        pass
    return frames, divs, bench


def cdi_anual() -> float | None:
    """CDI anualizado (% a.a., BCB SGS 4389)."""
    try:
        with urllib.request.urlopen(
            "https://api.bcb.gov.br/dados/serie/bcdata.sgs.4389/dados/ultimos/1?formato=json", timeout=20
        ) as r:
            return float(json.loads(r.read())[0]["valor"])
    except Exception:  # noqa: BLE001
        return None


# ----------------------------------------------------------------------------- análise

def fundamentals(info: dict, price: float, divs: pd.Series, last_date) -> dict:
    # Proventos e cotações vêm do mesmo download: mesmo fuso no índice.
    d12 = divs[divs.index > pd.Timestamp(last_date) - timedelta(days=365)] if len(divs) else divs
    soma = float(d12.sum()) if len(d12) else 0.0
    vp = _num(info["vp_cota"])
    vp_12m = _num(info.get("vp_12m"))
    return {
        "p_vp": _r(price / vp) if vp else None,
        "dy_12m_pct": _r(soma / price * 100) if price else None,
        "proventos_12m": _r(soma, 4),
        "pagamentos_12m": int(len(d12)),
        "ultimo_provento": _r(float(d12.iloc[-1]), 4) if len(d12) else None,
        "ultimo_provento_data": d12.index[-1].date().isoformat() if len(d12) else None,
        "vp_cota": _r(vp),
        "vp_12m_pct": _r((vp / vp_12m - 1) * 100) if vp and vp_12m else None,
        "segmento": info.get("segmento"),
        "mandato": info.get("mandato"),
        "gestao": info.get("gestao"),
        "cotistas": int(info["cotistas"]) if info.get("cotistas") else None,
        "patrimonio": _r(_num(info.get("patrimonio_liquido")), 0),
        "taxa_adm_mes_pct": _r(_num(info.get("taxa_adm_pct")), 4),
        "informe_cvm": info["ref_date"].isoformat()[:7] if info.get("ref_date") else None,
    }


def quality_issues(f: dict, fin_volume: float) -> list[str]:
    q = QUALITY
    out = []
    if fin_volume < q["min_fin_volume"]:
        out.append("liquidez")
    if f["p_vp"] is None or not (q["pvp_min"] <= f["p_vp"] <= q["pvp_max"]):
        out.append("P/VP")
    if f["dy_12m_pct"] is None or not (q["dy_min"] <= f["dy_12m_pct"] <= q["dy_max"]):
        out.append("DY")
    if f["pagamentos_12m"] < q["min_pagamentos"]:
        out.append("pagamentos")
    if f["vp_12m_pct"] is not None and f["vp_12m_pct"] < q["vp_queda_max"]:
        out.append("VP em queda")
    return out


def bonus(f: dict, cdi: float | None, taxa_mediana: float | None) -> tuple[int, list[str]]:
    """Até 20 pontos pelos fundamentos."""
    pts, why = 0, []
    dy = f["dy_12m_pct"] or 0
    if cdi:
        # Provento de FII é isento de IR para pessoa física; o CDI paga 15% de IR no longo prazo.
        cdi_liq = cdi * 0.85
        if dy >= cdi_liq:
            pts += 8; why.append(f"DY {dy:.1f}% acima do CDI líquido ({cdi_liq:.1f}%)")
        elif dy >= cdi_liq * 0.85:
            pts += 4; why.append(f"DY {dy:.1f}% perto do CDI líquido ({cdi_liq:.1f}%)")
    pvp = f["p_vp"] or 9
    if pvp < 0.95:
        pts += 5; why.append(f"P/VP {pvp:.2f}: abaixo do valor patrimonial")
    elif pvp < 1.0:
        pts += 3; why.append(f"P/VP {pvp:.2f}: levemente abaixo do valor patrimonial")
    taxa = f["taxa_adm_mes_pct"]
    if taxa is not None and taxa_mediana is not None and taxa <= taxa_mediana:
        pts += 4; why.append("Taxa de administração abaixo da mediana dos FIIs analisados")
    cot = f["cotistas"] or 0
    if cot >= 100_000:
        pts += 3; why.append(f"Base grande: {cot / 1000:.0f} mil cotistas")
    elif cot >= 30_000:
        pts += 2
    return min(pts, 20), why


# ----------------------------------------------------------------------------- IA

SYSTEM = """Você é um gestor que faz swing trade em fundos imobiliários (FIIs) da B3, operações
de 5 a 20 pregões. Avalie com rigor e conservadorismo o setup técnico E os fundamentos fornecidos.
Lembre que FII oscila pouco, paga proventos mensais isentos de IR e que a data-ex derruba o preço
no valor do provento. Use SOMENTE os dados fornecidos; não invente números nem notícias.
Responda em português do Brasil, APENAS com JSON válido:
{
  "veredito": "Operar" | "Aguardar" | "Evitar",
  "confianca": "Alta" | "Média" | "Baixa",
  "tese": 2-3 frases explicando o porquê (técnico + fundamentos),
  "gatilho_entrada": condição objetiva para entrar (ex.: "fechamento acima de R$ X com volume >= Nx da média 20d"),
  "gatilho_preco": número, o fechamento mínimo em R$ do gatilho, ou null,
  "gatilho_volume": número, o volume mínimo em múltiplos da média de 20 dias, ou null,
  "gestao": como conduzir (stop, parcial no alvo 1, data-ex no caminho),
  "horizonte": ex. "5 a 20 pregões",
  "riscos": [2-4 riscos],
  "checklist": ["✅/⚠️/❌ item", 4-6 itens]
}"""


def ai_review(client, pick: dict, name: str, bench_trend: str, cdi: float | None) -> dict | None:
    from openai import APIStatusError, RateLimitError

    m, f = pick["metrics"], pick["fundamentals"]
    news = news_for(pick["code"])
    prompt = "\n".join([
        f"FII {pick['code']} ({name}), segmento {f['segmento'] or '?'}, mandato {f['mandato'] or '?'}, gestão {f['gestao'] or '?'}. Dados até {m['date']}. IFIX: {bench_trend}.",
        f"Fundamentos: P/VP {f['p_vp']} | DY 12m {f['dy_12m_pct']}% ({f['pagamentos_12m']} pagamentos, último R$ {f['ultimo_provento']} em {f['ultimo_provento_data']}) | VP/cota R$ {f['vp_cota']} ({f['vp_12m_pct']}% em 12 meses) | {f['cotistas']} cotistas | patrimônio R$ {f['patrimonio']} | CDI {cdi}% a.a.",
        f"Setup: {pick['setup']} | nota {pick['score']}/100 (técnica {pick['tech_score']} + fundamentos {pick['bonus']})",
        f"Preço R$ {pick['price']:.2f} | MM20 {m['ma20']} | MM50 {m['ma50']} | MM200 {m['ma200']} | distância da MM20 {m['dist_ma20_pct']}%",
        f"RSI14 {pick['rsi']:.1f} | histograma MACD {m['macd_hist']} | volume {m['vol_ratio']}x a média 20d | ATR {pick['atr_pct']:.1f}% do preço",
        f"Retornos (ajustados por proventos): 5d {m['ret5_pct']}% | 20d {m['ret20_pct']}% | 60d {m['ret60_pct']}% | força relativa vs IFIX 20d {_r(pick['rs20'], 1)} p.p., 60d {m['rs60_pp']} p.p.",
        f"Plano calculado: entrada R$ {pick['entry']:.2f}, stop R$ {pick['stop']:.2f} (-{pick['risk_pct']:.1f}%), alvo 1 R$ {pick['target']:.2f} (2R), alvo 2 R$ {pick['target2']:.2f} (3R)",
        "Pontos fortes: " + ("; ".join(m["reasons"]) or "nenhum"),
        "Alertas: " + ("; ".join(m["warnings"]) or "nenhum"),
        "Notícias recentes:", *(news or ["nenhuma disponível"]),
    ])
    for model in MODELS:
        for _ in range(3):
            try:
                resp = client.chat.completions.create(
                    model=model,
                    messages=[{"role": "system", "content": SYSTEM}, {"role": "user", "content": prompt}],
                    response_format={"type": "json_object"},
                    temperature=0.2,
                    max_completion_tokens=2000,
                    extra_body={"reasoning_effort": "low"},
                )
                data = json.loads(resp.choices[0].message.content)
                data["model"] = model
                data["news"] = news
                return data
            except RateLimitError as e:
                wait = float(e.response.headers.get("retry-after", 20)) if e.response is not None else 20
                print(f"    limite da Groq em {model}; aguardando {wait:.0f}s…")
                time.sleep(min(wait, 60) + 1)
            except (APIStatusError, json.JSONDecodeError) as e:
                print(f"    erro em {model}: {str(e)[:160]}")
                break
    return None


# ----------------------------------------------------------------------------- main

def main() -> int:
    dry = "--dry-run" in sys.argv
    url = os.environ.get("DATABASE_URL", "").strip()
    key = os.environ.get("GROQ_API_KEY", "").strip()
    if not url or (not dry and not key):
        print("ERRO: defina DATABASE_URL e GROQ_API_KEY", file=sys.stderr)
        return 1

    with psycopg.connect(url) as conn, conn.cursor() as cur:
        uni = universe(cur)
    codes = sorted(uni)
    print(f"[fii] universo: {len(codes)} FIIs (CVM: público geral, PL >= R$ 300 mi, >= 5 mil cotistas)")
    frames, divs, bench = download(codes)
    cdi = cdi_anual()

    bench_chg20, bench_trend = None, "sem dados"
    if bench is not None and len(bench) > 50:
        bench_chg20 = (bench.iloc[-1] / bench.iloc[-21] - 1) * 100
        above = bench.iloc[-1] > bench.rolling(50).mean().iloc[-1]
        bench_trend = f"{'acima' if above else 'abaixo'} da MM50, {bench_chg20:+.1f}% em 20 dias"

    taxas = [t for c in frames if (t := _num(uni[c].get("taxa_adm_pct"))) is not None]
    taxa_mediana = statistics.median(taxas) if taxas else None

    results, rejected = [], {}
    for c, df in frames.items():
        price = float(df["Close"].iloc[-1])
        f = fundamentals(uni[c], price, divs.get(c, pd.Series(dtype=float)), df.index[-1])
        fin_vol = float((df["Close"] * df["Volume"]).tail(20).mean() or 0)
        issues = quality_issues(f, fin_vol)
        if issues:
            for i in issues:
                rejected[i] = rejected.get(i, 0) + 1
            continue
        pick = evaluate(c, df, bench, min_fin_volume=QUALITY["min_fin_volume"], stretch=STRETCH, bench_name="IFIX")
        if not pick:
            continue
        pts, why = bonus(f, cdi, taxa_mediana)
        pick["tech_score"] = pick["score"]
        pick["bonus"] = pts
        pick["score"] = int(max(0, min(100, round(pick["score"] * 0.8 + pts))))
        pick["metrics"]["reasons"] += why
        pick["fundamentals"] = f
        pick["name"] = uni[c]["nome"]
        results.append(pick)

    results.sort(key=lambda r: (r["score"], r["rs20"] or -999), reverse=True)
    ranked = results[:KEEP]
    print(f"[fii] {len(frames)} com cotação, {len(results)} passaram no filtro de qualidade. IFIX: {bench_trend}. CDI: {cdi}% a.a.")
    print("[fii] reprovados por: " + ", ".join(f"{k} {v}" for k, v in sorted(rejected.items(), key=lambda x: -x[1])))
    candidates = [r for r in ranked if r["score"] >= MIN_SCORE_FOR_AI and r["setup"] != "Sem setup"][:TOP_N]

    for i, p in enumerate(ranked, start=1):
        f = p["fundamentals"]
        mark = "*" if p in candidates else " "
        print(f"{mark}{i:2} {p['code']:7} nota {p['score']:3} ({p['tech_score']}+{p['bonus']:2}) {p['setup']:22} "
              f"R$ {p['price']:7.2f} P/VP {f['p_vp']} DY {f['dy_12m_pct']}% pag {f['pagamentos_12m']} "
              f"VP12m {f['vp_12m_pct']}% stop {p['stop']:.2f} alvo {p['target']:.2f} · {f['segmento']}")

    if dry:
        print(f"[fii] dry-run: {len(candidates)} iriam para a IA; nada gravado.")
        return 0

    from openai import OpenAI

    client = OpenAI(api_key=key, base_url="https://api.groq.com/openai/v1", timeout=120, max_retries=0)
    for i, pick in enumerate(candidates):
        print(f"[IA {i + 1}/{len(candidates)}] {pick['code']} · {pick['setup']} · nota {pick['score']}")
        pick["ai"] = ai_review(client, pick, pick["name"] or pick["code"], bench_trend, cdi)
        pick["selected"] = True
        if pick["ai"]:
            print(f"    {pick['ai'].get('veredito')} ({pick['ai'].get('confianca')})")
        if i < len(candidates) - 1:
            time.sleep(PAUSE_SECONDS)

    with psycopg.connect(url) as conn, conn.cursor() as cur:
        cur.execute(SCHEMA_FILE.read_text(encoding="utf-8"))
        cur.execute(
            """INSERT INTO fii_swing_runs (universe_size, screened, ibov_chg20, ibov_trend, params)
               VALUES (%s,%s,%s,%s,%s::jsonb) RETURNING id""",
            (len(codes), len(results), _r(bench_chg20), bench_trend, json.dumps({
                "bench": "IFIX", "quality": QUALITY, "stretch": STRETCH, "top_n": TOP_N,
                "min_score": MIN_SCORE_FOR_AI, "cdi": cdi, "rejected": rejected,
            })),
        )
        run_id = cur.fetchone()[0]
        for rank, p in enumerate(ranked, start=1):
            p["metrics"]["tech_score"] = p["tech_score"]
            p["metrics"]["bonus"] = p["bonus"]
            cur.execute(
                """INSERT INTO fii_swing_picks (run_id, rank, code, name, setup, score, price, entry, stop,
                       target, target2, risk_pct, reward_pct, rsi, atr_pct, fin_volume, rs20,
                       selected, metrics, ai, fundamentals)
                   VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s::jsonb,%s::jsonb,%s::jsonb)""",
                (run_id, rank, p["code"], p["name"], p["setup"], p["score"],
                 _r(p["price"]), _r(p["entry"]), _r(p["stop"]), _r(p["target"]), _r(p["target2"]),
                 _r(p["risk_pct"]), _r(p["reward_pct"]), _r(p["rsi"], 1), _r(p["atr_pct"]),
                 _num(p["fin_volume"]), _r(p["rs20"]), p.get("selected", False),
                 json.dumps(p["metrics"], ensure_ascii=False),
                 json.dumps(p.get("ai"), ensure_ascii=False) if p.get("ai") else None,
                 json.dumps(p["fundamentals"], ensure_ascii=False)),
            )
            # cotações recentes (ajustadas por proventos) para os minigráficos
            df = frames[p["code"]].tail(60)
            cur.executemany(
                """INSERT INTO stock_daily (code, date, open, high, low, close, volume, data_source)
                   VALUES (%s,%s,%s,%s,%s,%s,%s,'Yahoo Finance')
                   ON CONFLICT (code, date) DO UPDATE SET open = EXCLUDED.open, high = EXCLUDED.high,
                       low = EXCLUDED.low, close = EXCLUDED.close, volume = EXCLUDED.volume""",
                [(p["code"], ts.date(), _num(r["Open"]), _num(r["High"]), _num(r["Low"]),
                  _num(r["Close"]), _num(r["Volume"])) for ts, r in df.iterrows()],
            )
    print(f"[fii] rodada {run_id} gravada: {len(ranked)} no ranking, {len(candidates)} avaliados pela IA.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
