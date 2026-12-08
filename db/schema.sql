-- Schema do Postgres (Neon) usado pelo app web.
-- Idempotente: pode ser executado várias vezes.

CREATE TABLE IF NOT EXISTS users (
    id            SERIAL PRIMARY KEY,
    email         TEXT NOT NULL UNIQUE,
    name          TEXT,
    password_hash TEXT NOT NULL,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Relatórios de IA gerados pelo daily_stock_analysis (tabela analysis_history do SQLite).
CREATE TABLE IF NOT EXISTS analyses (
    id               BIGSERIAL PRIMARY KEY,
    query_id         TEXT,
    code             TEXT NOT NULL,
    name             TEXT,
    report_type      TEXT,
    sentiment_score  INTEGER,
    operation_advice TEXT,
    trend_prediction TEXT,
    analysis_summary TEXT,
    raw_result       JSONB,
    news_content     TEXT,
    ideal_buy        DOUBLE PRECISION,
    secondary_buy    DOUBLE PRECISION,
    stop_loss        DOUBLE PRECISION,
    take_profit      DOUBLE PRECISION,
    created_at       TIMESTAMPTZ NOT NULL,
    synced_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (code, created_at)
);
CREATE INDEX IF NOT EXISTS ix_analyses_code_time ON analyses (code, created_at DESC);

-- Cotações diárias + indicadores (tabela stock_daily do SQLite).
CREATE TABLE IF NOT EXISTS stock_daily (
    code         TEXT NOT NULL,
    date         DATE NOT NULL,
    open         DOUBLE PRECISION,
    high         DOUBLE PRECISION,
    low          DOUBLE PRECISION,
    close        DOUBLE PRECISION,
    volume       DOUBLE PRECISION,
    amount       DOUBLE PRECISION,
    pct_chg      DOUBLE PRECISION,
    ma5          DOUBLE PRECISION,
    ma10         DOUBLE PRECISION,
    ma20         DOUBLE PRECISION,
    volume_ratio DOUBLE PRECISION,
    data_source  TEXT,
    PRIMARY KEY (code, date)
);

-- Screener de swing trade da B3 (b3/swing_screener.py).
CREATE TABLE IF NOT EXISTS swing_runs (
    id            BIGSERIAL PRIMARY KEY,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    universe_size INTEGER,
    screened      INTEGER,
    ibov_chg20    DOUBLE PRECISION,
    ibov_trend    TEXT,
    params        JSONB
);

CREATE TABLE IF NOT EXISTS swing_picks (
    id          BIGSERIAL PRIMARY KEY,
    run_id      BIGINT NOT NULL REFERENCES swing_runs(id) ON DELETE CASCADE,
    rank        INTEGER NOT NULL,
    code        TEXT NOT NULL,
    name        TEXT,
    setup       TEXT,
    score       INTEGER,
    price       DOUBLE PRECISION,
    entry       DOUBLE PRECISION,
    stop        DOUBLE PRECISION,
    target      DOUBLE PRECISION,
    target2     DOUBLE PRECISION,
    risk_pct    DOUBLE PRECISION,
    reward_pct  DOUBLE PRECISION,
    rsi         DOUBLE PRECISION,
    atr_pct     DOUBLE PRECISION,
    fin_volume  DOUBLE PRECISION,
    rs20        DOUBLE PRECISION,
    selected    BOOLEAN NOT NULL DEFAULT false,
    metrics     JSONB,
    ai          JSONB
);
CREATE INDEX IF NOT EXISTS ix_swing_picks_run ON swing_picks (run_id, rank);

-- Cotações diárias dos indicadores de mercado (Ibovespa, dólar, Brent).
-- Gravada por b3/market_snapshot.py; lida pelo painel de mercado do app.
CREATE TABLE IF NOT EXISTS market_daily (
    symbol  TEXT NOT NULL,
    date    DATE NOT NULL,
    open    DOUBLE PRECISION,
    high    DOUBLE PRECISION,
    low     DOUBLE PRECISION,
    close   DOUBLE PRECISION,
    volume  DOUBLE PRECISION,
    PRIMARY KEY (symbol, date)
);

-- Perfil das empresas do swing trade (b3/company_profiles.py): dados do Yahoo
-- Finance e um resumo em pt-BR gerado por IA. Um registro por ação, renovado a
-- cada 7 dias; lido pelo modal "Sobre a empresa".
CREATE TABLE IF NOT EXISTS company_profiles (
    code        TEXT PRIMARY KEY,
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    info        JSONB NOT NULL,
    summary     JSONB
);

-- Carteira (playbook) de cada usuário: lançamentos de compra e venda e o plano
-- de faixas (stop, alvos, prazo) de cada ação em carteira. Dado pessoal: toda
-- consulta filtra por user_id. Nada é apagado: lançamento errado ganha revoked_at.
CREATE TABLE IF NOT EXISTS portfolio_trades (
    id          BIGSERIAL PRIMARY KEY,
    user_id     INTEGER NOT NULL REFERENCES users(id),
    code        TEXT NOT NULL,
    side        TEXT NOT NULL CHECK (side IN ('compra', 'venda')),
    qty         INTEGER NOT NULL CHECK (qty > 0),
    price       DOUBLE PRECISION NOT NULL CHECK (price > 0),
    traded_at   DATE NOT NULL,
    note        TEXT,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    revoked_at  TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS ix_portfolio_trades_user ON portfolio_trades (user_id, code, traded_at);

CREATE TABLE IF NOT EXISTS portfolio_plans (
    user_id          INTEGER NOT NULL REFERENCES users(id),
    code             TEXT NOT NULL,
    stop             DOUBLE PRECISION,
    alvo1            DOUBLE PRECISION,
    alvo2            DOUBLE PRECISION,
    gatilho_reforco  DOUBLE PRECISION,
    prazo_pregoes    INTEGER NOT NULL DEFAULT 15,
    origem           TEXT NOT NULL CHECK (origem IN ('swing', 'volatilidade', 'manual')),
    plano_de         DATE,
    updated_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, code)
);
