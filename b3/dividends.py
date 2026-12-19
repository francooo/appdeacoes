"""Melhores para dividendos: ações da B3 e FIIs que pagam bem de forma sustentável.

Ações (universo líquido do swing, DEFAULT_UNIVERSE):
  - Yahoo: 6 anos de cotação e proventos; `info` para lucro por ação, ROE, dívida,
    caixa, EBITDA e setor (às vezes vem vazio: o que faltar vira "sem dado").
  - Filtro: liquidez >= R$ 5 mi/dia, pagou em >= 4 dos últimos 5 anos, DY 12m >= 4%,
    lucro por ação > 0 e payout <= 100% (quando houver dado).
  - Nota 0–100: DY médio de 5 anos (25), DY 12m (15), constância (15), crescimento dos
    proventos (10), payout saudável (15), ROE (10), dívida líquida/EBITDA (10).
FIIs (universo e filtro de qualidade do swing de FIIs, b3/fii_swing.py):
  - Nota 0–100: DY 12m contra o CDI líquido (30), estabilidade dos proventos mensais (20),
    pagamentos em 12 meses (15), P/VP (15), VP preservado (10), liquidez e cotistas (10).
Preço teto ligado ao CDI (CDI líquido = CDI × 0,85):
  - ações: DY exigido = maior entre 6% e 50% do CDI líquido; teto = o menor entre a média
    dos proventos dos últimos 3 anos completos e os proventos de 12 meses, ÷ DY exigido;
  - FIIs: DY exigido = 85% do CDI líquido; teto = proventos de 12 meses ÷ DY exigido.
A IA (Groq) comenta os 5 melhores de cada lista; as contas e o ranking são do sistema.
Grava em dividend_runs / dividend_picks.

Uso:
    DATABASE_URL=... GROQ_API_KEY=... python b3/dividends.py [--dry-run]
"""

from __future__ import annotations

import json
import os
import statistics
import sys
import time
from datetime import timedelta
from pathlib import Path

import pandas as pd
import psycopg
import yfinance as yf

sys.path.insert(0, str(Path(__file__).resolve().parent))
import fii_swing  # noqa: E402
from swing_screener import DEFAULT_UNIVERSE, MODELS, _num, _r, news_for  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
SCHEMA_FILE = ROOT / "db" / "schema.sql"

KEEP = 30
AI_TOP = int(os.environ.get("DIVIDENDS_AI_TOP", 5))
PAUSE_SECONDS = float(os.environ.get("SWING_PAUSE_SECONDS", 15))

STOCK_RULES = {"min_fin_volume": 5e6, "min_anos_pagos": 4, "min_dy12": 4.0, "max_payout": 100.0}
FINANCIAL = ("Financial Services",)  # bancos/seguradoras: dívida/EBITDA não se aplica


def clamp(v: float, lo: float = 0.0, hi: float = 1.0) -> float:
    return max(lo, min(hi, v))


def required_dy(cdi: float | None) -> tuple[float, float]:
    """DY exigido (% a.a.) para ações e FIIs, a partir do CDI líquido de IR."""
    if not cdi:
        return 6.0, 10.0
    liq = cdi * 0.85
    return round(max(6.0, liq * 0.5), 2), round(liq * 0.85, 2)


# ----------------------------------------------------------------------------- ações

def stock_history(codes: list[str]):
    raw = yf.download([f"{c}.SA" for c in codes], period="6y", interval="1d", group_by="ticker",
                      auto_adjust=False, actions=True, threads=True, progress=False)
    out = {}
    for c in codes:
        try:
            df = raw[f"{c}.SA"].dropna(subset=["Close"])
        except KeyError:
            continue
        if len(df) >= 250:
            out[c] = df
    return out


def stock_metrics(df: pd.DataFrame) -> dict:
    close, vol = df["Close"], df["Volume"]
    divs = df["Dividends"] if "Dividends" in df else pd.Series(dtype=float)
    divs = divs[divs > 0]
    last = df.index[-1]
    price = float(close.iloc[-1])
    year = last.year
    years = list(range(year - 5, year))  # 5 anos completos
    by_year = divs.groupby(divs.index.year).sum() if len(divs) else pd.Series(dtype=float)
    close_year = close.groupby(close.index.year).mean()
    dy_years = []
    for y in years:
        paid = float(by_year.get(y, 0.0))
        avg = float(close_year.get(y, float("nan")))
        dy_years.append(paid / avg * 100 if avg and avg == avg else 0.0)
    paid_years = [float(by_year.get(y, 0.0)) for y in years]
    d12 = divs[divs.index > last - timedelta(days=365)]
    div12 = float(d12.sum())
    recent, older = paid_years[-2:], paid_years[:3]
    trend = (statistics.mean(recent) / statistics.mean(older) - 1) * 100 if statistics.mean(older) > 0 else None
    return {
        "price": price,
        "fin_volume": float((close * vol).tail(20).mean() or 0),
        "div12": div12,
        "dy12": div12 / price * 100 if price else 0.0,
        "dy5": statistics.mean(dy_years),
        "anos_pagos": sum(1 for v in paid_years if v > 0),
        "trend_pct": trend,
        "dpa_3a": statistics.mean(paid_years[-3:]),
        "por_ano": {str(y): round(float(by_year.get(y, 0.0)), 4) for y in range(year - 5, year + 1)},
        "date": last.date().isoformat(),
    }


def score_stock(m: dict, info: dict) -> tuple[int, list[str], list[str], dict]:
    pts, why, alerts = 0.0, [], []
    dy5, dy12 = m["dy5"], m["dy12"]
    pts += 25 * clamp((dy5 - 3) / 7)
    why.append(f"DY médio de 5 anos {dy5:.1f}%")
    extra = dy5 > 0 and dy12 > dy5 * 1.8
    p12 = 15 * clamp((dy12 - 4) / 6)
    if extra:
        p12 = min(p12, 7)
        alerts.append(f"DY de 12m ({dy12:.1f}%) muito acima da média de 5 anos ({dy5:.1f}%): pode ser provento extraordinário")
    pts += p12
    pts += 3 * m["anos_pagos"]
    if m["anos_pagos"] == 5:
        why.append("Pagou proventos nos 5 últimos anos")
    t = m["trend_pct"]
    if t is None:
        pts += 3
    elif t >= 10:
        pts += 10; why.append(f"Proventos crescendo ({t:+.0f}% nos 2 últimos anos contra os 3 anteriores)")
    elif t >= 0:
        pts += 6
    elif t >= -15:
        pts += 3
    else:
        alerts.append(f"Proventos em queda ({t:+.0f}% nos 2 últimos anos contra os 3 anteriores)")

    eps = _num(info.get("trailingEps"))
    payout = m["div12"] / eps * 100 if eps and eps > 0 else None
    if payout is None:
        pts += 7
    elif 25 <= payout <= 80:
        pts += 15; why.append(f"Payout saudável ({payout:.0f}% do lucro)")
    elif payout < 25:
        pts += 8
    else:
        pts += 7; alerts.append(f"Payout alto ({payout:.0f}% do lucro): sobra pouco para crescer ou para manter o provento")

    roe = _num(info.get("returnOnEquity"))
    roe = roe * 100 if roe is not None else None
    if roe is None:
        pts += 4
    elif roe >= 20:
        pts += 10; why.append(f"ROE alto ({roe:.0f}%)")
    elif roe >= 12:
        pts += 7
    elif roe >= 8:
        pts += 3

    sector = info.get("sector")
    nd_ebitda = None
    if sector in FINANCIAL:
        pts += 5
    else:
        debt, cash, ebitda = _num(info.get("totalDebt")), _num(info.get("totalCash")), _num(info.get("ebitda"))
        if debt is not None and ebitda and ebitda > 0:
            nd_ebitda = (debt - (cash or 0)) / ebitda
            if nd_ebitda <= 1:
                pts += 10; why.append(f"Dívida baixa ({nd_ebitda:.1f}× o EBITDA)")
            elif nd_ebitda <= 2.5:
                pts += 7
            elif nd_ebitda <= 3.5:
                pts += 3
            else:
                alerts.append(f"Dívida alta ({nd_ebitda:.1f}× o EBITDA): pode limitar os proventos")
        else:
            pts += 4
    extras = {
        "payout_pct": _r(payout, 1),
        "roe_pct": _r(roe, 1),
        "div_liq_ebitda": _r(nd_ebitda, 2),
        "setor": sector,
        "lpa": _r(eps),
    }
    return int(round(min(100, pts))), why, alerts, extras


def stock_issues(m: dict, info: dict) -> list[str]:
    r = STOCK_RULES
    out = []
    if m["fin_volume"] < r["min_fin_volume"]:
        out.append("liquidez")
    if m["anos_pagos"] < r["min_anos_pagos"]:
        out.append("constância")
    if m["dy12"] < r["min_dy12"]:
        out.append("DY 12m")
    eps = _num(info.get("trailingEps"))
    if eps is not None and eps <= 0:
        out.append("prejuízo")
    elif eps and m["div12"] / eps * 100 > r["max_payout"]:
        out.append("payout > 100%")
    return out


# ----------------------------------------------------------------------------- FIIs

def score_fii(f: dict, d12: pd.Series, fin_vol: float, cdi_liq: float | None) -> tuple[int, list[str], list[str], dict]:
    pts, why, alerts = 0.0, [], []
    dy = f["dy_12m_pct"] or 0
    ref = cdi_liq or 11.0
    ratio = dy / ref
    if ratio > 1.4:
        # DY muito acima da renda fixa costuma embutir risco (crédito, inadimplência, provento não recorrente).
        pts += 18
        alerts.append(f"DY {dy:.1f}% muito acima do CDI líquido ({ref:.1f}%): pode embutir risco de crédito ou provento não recorrente")
    else:
        pts += 30 * clamp((ratio - 0.7) / 0.45)
        if ratio >= 1:
            why.append(f"DY {dy:.1f}% acima do CDI líquido ({ref:.1f}%)")
    vals = [float(v) for v in d12.values]
    cv = statistics.pstdev(vals) / statistics.mean(vals) if len(vals) >= 3 and statistics.mean(vals) > 0 else None
    if cv is None:
        pts += 5
    elif cv <= 0.05:
        pts += 20; why.append("Proventos mensais muito estáveis")
    elif cv <= 0.10:
        pts += 12
    elif cv <= 0.20:
        pts += 6
    elif cv <= 0.35:
        pts += 4
    else:
        alerts.append("Proventos mensais irregulares nos últimos 12 meses")
    pg = f["pagamentos_12m"]
    pts += 15 if pg >= 12 else 10 if pg == 11 else 5
    pvp = f["p_vp"] or 9
    if pvp <= 0.85:
        pts += 15; why.append(f"P/VP {pvp:.2f}: bem abaixo do patrimônio")
    elif pvp <= 0.95:
        pts += 10
    elif pvp <= 1.05:
        pts += 5
    vp = f["vp_12m_pct"]
    if vp is None:
        pts += 5
    elif vp >= 0:
        pts += 10; why.append("Valor patrimonial da cota preservado em 12 meses")
    elif vp >= -3:
        pts += 6
    elif vp >= -6:
        pts += 3
    else:
        pts += 2; alerts.append(f"Valor patrimonial da cota caiu {vp:.1f}% em 12 meses")
    pts += 5 if fin_vol >= 5e6 else 3 if fin_vol >= 2e6 else 1
    cot = f["cotistas"] or 0
    pts += 5 if cot >= 100_000 else 3 if cot >= 30_000 else 1
    monthly = {d.strftime("%Y-%m"): round(float(v), 4) for d, v in d12.items()}
    return int(round(min(100, pts))), why, alerts, {"cv_proventos": _r(cv, 3), "por_mes": monthly}


# ----------------------------------------------------------------------------- IA

SYSTEM = """Você é um analista de renda (dividendos) da B3. Comente uma ação ou um FII que o sistema
classificou entre as melhores pagadoras. Use SOMENTE os dados fornecidos; não invente números nem
notícias; não recomende comprar nem vender. Responda em português do Brasil, APENAS com JSON válido:
{
  "tese": 2-3 frases: por que a empresa/fundo paga bem e se isso parece sustentável,
  "por_que_paga": 1 frase sobre a origem dos proventos (lucro recorrente, aluguéis, CRIs etc.),
  "riscos": [2-4 riscos para o provento],
  "acompanhar": [2-3 indicadores ou eventos a acompanhar]
}"""


def ai_comment(client, kind: str, p: dict, cdi: float | None) -> dict | None:
    from openai import APIStatusError, RateLimitError

    news = news_for(p["code"])
    m = p["metrics"]
    if kind == "acao":
        facts = (f"Ação {p['code']} ({p['name']}), setor {m.get('setor') or '?'}. Preço R$ {p['price']:.2f}. "
                 f"DY 12m {p['dy12']:.1f}% | DY médio 5 anos {p['dy5']:.1f}% | pagou em {m['anos_pagos']} dos últimos 5 anos | "
                 f"proventos por ano {m['por_ano']} | tendência {m['trend_pct']}% | payout {m['payout_pct']}% | ROE {m['roe_pct']}% | "
                 f"dívida líquida/EBITDA {m['div_liq_ebitda']}")
    else:
        f = m["fundamentos"]
        facts = (f"FII {p['code']} ({p['name']}), segmento {f['segmento'] or '?'}, mandato {f['mandato'] or '?'}, gestão {f['gestao'] or '?'}. "
                 f"Preço R$ {p['price']:.2f}. DY 12m {p['dy12']:.1f}% | {f['pagamentos_12m']} pagamentos em 12 meses | proventos por mês {m['por_mes']} | "
                 f"P/VP {f['p_vp']} | VP/cota {f['vp_12m_pct']}% em 12 meses | {f['cotistas']} cotistas")
    prompt = "\n".join([
        facts,
        f"Nota de renda do sistema: {p['score']}/100. Preço teto (DY exigido ligado ao CDI de {cdi}% a.a.): R$ {p['teto']:.2f} "
        f"| margem até o teto {p['margem']:+.1f}%.",
        "Pontos fortes: " + ("; ".join(p["why"]) or "nenhum"),
        "Alertas: " + ("; ".join(p["alerts"]) or "nenhum"),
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
                    max_completion_tokens=1500,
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

def stocks(dy_req: float) -> tuple[list[dict], dict[str, int]]:
    universe = sorted({c.strip().upper() for c in DEFAULT_UNIVERSE.split() if c.strip()})
    hist = stock_history(universe)
    picks, rejected = [], {}
    for c, df in hist.items():
        m = stock_metrics(df)
        pre = stock_issues(m, {})
        if pre:  # reprovado sem precisar do info (poupa chamadas ao Yahoo)
            for i in pre:
                rejected[i] = rejected.get(i, 0) + 1
            continue
        try:
            info = yf.Ticker(f"{c}.SA").info or {}
        except Exception:  # noqa: BLE001
            info = {}
        if c.endswith("11"):
            # Unit (ex.: TAEE11 = 1 ON + 2 PN): o Yahoo dá o lucro por ação, mas o provento por unit,
            # e o payout sairia inflado. Sem lucro por unit confiável, o payout fica "sem dado".
            info = {k: v for k, v in info.items() if k != "trailingEps"}
        issues = stock_issues(m, info)
        if issues:
            for i in issues:
                rejected[i] = rejected.get(i, 0) + 1
            continue
        score, why, alerts, extras = score_stock(m, info)
        # Conservador: o menor entre a média de 3 anos e os últimos 12 meses (proventos em
        # queda ou extraordinários não inflam o teto).
        base = min(m["dpa_3a"], m["div12"]) if m["dpa_3a"] > 0 else 0.0
        teto = base / (dy_req / 100)
        picks.append({
            "code": c, "name": info.get("longName") or info.get("shortName") or c,
            "score": score, "price": m["price"], "dy12": m["dy12"], "dy5": m["dy5"],
            "teto": teto, "margem": (teto / m["price"] - 1) * 100 if m["price"] else 0.0,
            "fin_volume": m["fin_volume"], "why": why, "alerts": alerts,
            "metrics": {**extras, "anos_pagos": m["anos_pagos"], "trend_pct": _r(m["trend_pct"], 1),
                        "dpa_3a": _r(m["dpa_3a"], 4), "div12": _r(m["div12"], 4), "base_teto": _r(base, 4),
                        "por_ano": m["por_ano"],
                        "date": m["date"]},
        })
    picks.sort(key=lambda p: (p["score"], p["dy5"]), reverse=True)
    return picks, rejected


def fiis(url: str, dy_req: float, cdi_liq: float | None) -> tuple[list[dict], dict[str, int], int]:
    with psycopg.connect(url) as conn, conn.cursor() as cur:
        uni = fii_swing.universe(cur)
    frames, divs, _bench = fii_swing.download(sorted(uni))
    picks, rejected = [], {}
    for c, df in frames.items():
        price = float(df["Close"].iloc[-1])
        dv = divs.get(c, pd.Series(dtype=float))
        f = fii_swing.fundamentals(uni[c], price, dv, df.index[-1])
        fin_vol = float((df["Close"] * df["Volume"]).tail(20).mean() or 0)
        issues = fii_swing.quality_issues(f, fin_vol)
        if issues:
            for i in issues:
                rejected[i] = rejected.get(i, 0) + 1
            continue
        d12 = dv[dv.index > df.index[-1] - timedelta(days=365)] if len(dv) else dv
        score, why, alerts, extras = score_fii(f, d12, fin_vol, cdi_liq)
        teto = (f["proventos_12m"] or 0) / (dy_req / 100)
        picks.append({
            "code": c, "name": uni[c]["nome"], "score": score, "price": price,
            "dy12": f["dy_12m_pct"] or 0.0, "dy5": None, "teto": teto,
            "margem": (teto / price - 1) * 100 if price else 0.0, "fin_volume": fin_vol,
            "why": why, "alerts": alerts,
            "metrics": {**extras, "fundamentos": f, "date": df.index[-1].date().isoformat()},
        })
    picks.sort(key=lambda p: (p["score"], p["dy12"]), reverse=True)
    return picks, rejected, len(uni)


def main() -> int:
    dry = "--dry-run" in sys.argv
    url = os.environ.get("DATABASE_URL", "").strip()
    key = os.environ.get("GROQ_API_KEY", "").strip()
    if not url or (not dry and not key):
        print("ERRO: defina DATABASE_URL e GROQ_API_KEY", file=sys.stderr)
        return 1

    cdi = fii_swing.cdi_anual()
    cdi_liq = cdi * 0.85 if cdi else None
    req_acao, req_fii = required_dy(cdi)
    print(f"[div] CDI {cdi}% a.a.; DY exigido: ações {req_acao}%, FIIs {req_fii}%")

    acoes, rej_a = stocks(req_acao)
    print(f"[div] ações: {len(acoes)} passaram; reprovadas por: " + ", ".join(f"{k} {v}" for k, v in sorted(rej_a.items(), key=lambda x: -x[1])))
    fundos, rej_f, uni_f = fiis(url, req_fii, cdi_liq)
    print(f"[div] FIIs: {len(fundos)} de {uni_f} passaram; reprovados por: " + ", ".join(f"{k} {v}" for k, v in sorted(rej_f.items(), key=lambda x: -x[1])))

    for title, lst in (("AÇÕES", acoes), ("FIIs", fundos)):
        print(f"--- {title}")
        for i, p in enumerate(lst[:KEEP], start=1):
            dy5 = f"{p['dy5']:.1f}%" if p["dy5"] is not None else "  —  "
            print(f"{i:2} {p['code']:7} nota {p['score']:3} R$ {p['price']:8.2f} DY12 {p['dy12']:5.1f}% DY5 {dy5:>6} "
                  f"teto {p['teto']:8.2f} margem {p['margem']:+6.1f}% | {'; '.join(p['alerts'])[:90]}")

    if dry:
        print("[div] dry-run: nada gravado, IA não chamada.")
        return 0

    from openai import OpenAI

    client = OpenAI(api_key=key, base_url="https://api.groq.com/openai/v1", timeout=120, max_retries=0)
    todo = [("acao", p) for p in acoes[:AI_TOP]] + [("fii", p) for p in fundos[:AI_TOP]]
    for i, (kind, p) in enumerate(todo):
        print(f"[IA {i + 1}/{len(todo)}] {p['code']} · nota {p['score']}")
        p["ai"] = ai_comment(client, kind, p, cdi)
        if i < len(todo) - 1:
            time.sleep(PAUSE_SECONDS)

    with psycopg.connect(url) as conn, conn.cursor() as cur:
        cur.execute(SCHEMA_FILE.read_text(encoding="utf-8"))
        cur.execute(
            """INSERT INTO dividend_runs (cdi, dy_req_acao, dy_req_fii, params)
               VALUES (%s,%s,%s,%s::jsonb) RETURNING id""",
            (cdi, req_acao, req_fii, json.dumps({
                "acoes": {"universo": len(DEFAULT_UNIVERSE.split()), "passaram": len(acoes), "rejeitadas": rej_a, "regras": STOCK_RULES},
                "fiis": {"universo": uni_f, "passaram": len(fundos), "rejeitados": rej_f, "regras": fii_swing.QUALITY},
            }, ensure_ascii=False)),
        )
        run_id = cur.fetchone()[0]
        for kind, lst in (("acao", acoes), ("fii", fundos)):
            for rank, p in enumerate(lst[:KEEP], start=1):
                cur.execute(
                    """INSERT INTO dividend_picks (run_id, kind, rank, code, name, score, price, dy12, dy5, teto,
                           margem, fin_volume, why, alerts, metrics, ai)
                       VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s::jsonb,%s::jsonb,%s::jsonb,%s::jsonb)""",
                    (run_id, kind, rank, p["code"], p["name"], p["score"], _r(p["price"]), _r(p["dy12"]),
                     _r(p["dy5"]), _r(p["teto"]), _r(p["margem"], 1), _num(p["fin_volume"]),
                     json.dumps(p["why"], ensure_ascii=False), json.dumps(p["alerts"], ensure_ascii=False),
                     json.dumps(p["metrics"], ensure_ascii=False),
                     json.dumps(p.get("ai"), ensure_ascii=False) if p.get("ai") else None),
                )
    print(f"[div] rodada {run_id} gravada: {min(len(acoes), KEEP)} ações e {min(len(fundos), KEEP)} FIIs.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
