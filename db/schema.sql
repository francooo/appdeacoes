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

-- Swing de FIIs (b3/fii_swing.py): mesma estrutura do swing de ações, em tabelas
-- separadas para não misturar com os leitores do swing de ações. ibov_* guarda o IFIX.
-- fundamentals: P/VP, DY 12m, pagamentos, VP/cota, segmento, cotistas (CVM + Yahoo).
CREATE TABLE IF NOT EXISTS fii_swing_runs (
    id            BIGSERIAL PRIMARY KEY,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    universe_size INTEGER,
    screened      INTEGER,
    ibov_chg20    DOUBLE PRECISION,
    ibov_trend    TEXT,
    params        JSONB
);

CREATE TABLE IF NOT EXISTS fii_swing_picks (
    id            BIGSERIAL PRIMARY KEY,
    run_id        BIGINT NOT NULL REFERENCES fii_swing_runs(id) ON DELETE CASCADE,
    rank          INTEGER NOT NULL,
    code          TEXT NOT NULL,
    name          TEXT,
    setup         TEXT,
    score         INTEGER,
    price         DOUBLE PRECISION,
    entry         DOUBLE PRECISION,
    stop          DOUBLE PRECISION,
    target        DOUBLE PRECISION,
    target2       DOUBLE PRECISION,
    risk_pct      DOUBLE PRECISION,
    reward_pct    DOUBLE PRECISION,
    rsi           DOUBLE PRECISION,
    atr_pct       DOUBLE PRECISION,
    fin_volume    DOUBLE PRECISION,
    rs20          DOUBLE PRECISION,
    selected      BOOLEAN NOT NULL DEFAULT false,
    metrics       JSONB,
    ai            JSONB,
    fundamentals  JSONB
);
CREATE INDEX IF NOT EXISTS ix_fii_swing_picks_run ON fii_swing_picks (run_id, rank);

-- Melhores para dividendos (b3/dividends.py, semanal): ranking de ações e FIIs que pagam
-- bem de forma sustentável, com preço teto ligado ao CDI. kind: 'acao' | 'fii'.
CREATE TABLE IF NOT EXISTS dividend_runs (
    id           BIGSERIAL PRIMARY KEY,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    cdi          DOUBLE PRECISION,
    dy_req_acao  DOUBLE PRECISION,
    dy_req_fii   DOUBLE PRECISION,
    params       JSONB
);

CREATE TABLE IF NOT EXISTS dividend_picks (
    id          BIGSERIAL PRIMARY KEY,
    run_id      BIGINT NOT NULL REFERENCES dividend_runs(id) ON DELETE CASCADE,
    kind        TEXT NOT NULL CHECK (kind IN ('acao', 'fii')),
    rank        INTEGER NOT NULL,
    code        TEXT NOT NULL,
    name        TEXT,
    score       INTEGER,
    price       DOUBLE PRECISION,
    dy12        DOUBLE PRECISION,
    dy5         DOUBLE PRECISION,
    teto        DOUBLE PRECISION,
    margem      DOUBLE PRECISION,
    fin_volume  DOUBLE PRECISION,
    why         JSONB,
    alerts      JSONB,
    metrics     JSONB,
    ai          JSONB
);
CREATE INDEX IF NOT EXISTS ix_dividend_picks_run ON dividend_picks (run_id, kind, rank);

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

-- Caixa na corretora: movimentos de dinheiro lançados pelo usuário (aporte,
-- retirada, proventos, taxas) e ajustes da conferência com o saldo da
-- corretora. Nada é apagado: movimento errado ganha revoked_at.
CREATE TABLE IF NOT EXISTS portfolio_cash (
    id          BIGSERIAL PRIMARY KEY,
    user_id     INTEGER NOT NULL REFERENCES users(id),
    kind        TEXT NOT NULL CHECK (kind IN ('aporte', 'retirada', 'provento', 'taxa', 'ajuste')),
    valor       DOUBLE PRECISION NOT NULL CHECK (valor <> 0),
    moved_at    DATE NOT NULL,
    note        TEXT,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    revoked_at  TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS ix_portfolio_cash_user ON portfolio_cash (user_id, moved_at);

CREATE TABLE IF NOT EXISTS portfolio_cash_checks (
    id               BIGSERIAL PRIMARY KEY,
    user_id          INTEGER NOT NULL REFERENCES users(id),
    checked_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    saldo_corretora  DOUBLE PRECISION NOT NULL,
    saldo_sistema    DOUBLE PRECISION NOT NULL,
    diferenca        DOUBLE PRECISION NOT NULL
);
CREATE INDEX IF NOT EXISTS ix_portfolio_cash_checks_user ON portfolio_cash_checks (user_id, checked_at);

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
    prazo_desde      DATE,             -- início do prazo após renovar o plano (nulo = desde a 1ª compra)
    updated_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, code)
);

ALTER TABLE portfolio_plans ADD COLUMN IF NOT EXISTS prazo_desde DATE;

-- Revisão da posição ("o que mudou desde a sua compra"), gerada sob demanda.
-- data: fotos na compra × hoje, período, aportes, tese do swing, sinais, fundamentos e
-- leitura da IA. Uma válida por usuário, código e dia; "Atualizar" grava revoked_at.
CREATE TABLE IF NOT EXISTS portfolio_reviews (
    id           BIGSERIAL PRIMARY KEY,
    user_id      INTEGER NOT NULL REFERENCES users(id),
    code         TEXT NOT NULL,
    review_date  DATE NOT NULL,
    opened_at    DATE NOT NULL,
    risk         TEXT NOT NULL CHECK (risk IN ('baixo', 'moderado', 'alto')),
    risk_floor   TEXT NOT NULL CHECK (risk_floor IN ('baixo', 'moderado', 'alto')),
    data         JSONB NOT NULL,
    model        TEXT,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    revoked_at   TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS ix_portfolio_reviews_user ON portfolio_reviews (user_id, code, review_date);

-- Memória do assistente: só fatos que o usuário aprovou (as conversas não são
-- guardadas). Dado pessoal: toda consulta filtra por user_id. Nada é apagado:
-- fato revogado ganha revoked_at e o motivo.
CREATE TABLE IF NOT EXISTS assistant_memories (
    id             BIGSERIAL PRIMARY KEY,
    user_id        INTEGER NOT NULL REFERENCES users(id),
    tipo           TEXT NOT NULL CHECK (tipo IN ('perfil', 'objetivo', 'preferencia', 'interesse')),
    texto          TEXT NOT NULL,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    revoked_at     TIMESTAMPTZ,
    revoke_reason  TEXT
);
CREATE INDEX IF NOT EXISTS ix_assistant_memories_user ON assistant_memories (user_id) WHERE revoked_at IS NULL;

-- Interruptor "Usar memória" (desligado por padrão).
CREATE TABLE IF NOT EXISTS assistant_settings (
    user_id         INTEGER PRIMARY KEY REFERENCES users(id),
    memory_enabled  BOOLEAN NOT NULL DEFAULT false,
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Informe mensal dos FIIs (CVM Dados Abertos), carregado por b3/fii_monthly.py
-- (workflow fii-monthly.yml). Dado público; o ticker sai do ISIN.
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

-- Fechamento diário do mercado (b3/market_close.py): números do pregão (índices,
-- maiores altas e quedas das ações acompanhadas) e um parágrafo escrito pela IA só
-- com esses números. Um registro por pregão; lido pelo card do painel.
CREATE TABLE IF NOT EXISTS market_close (
    date        DATE PRIMARY KEY,
    data        JSONB NOT NULL,
    texto       TEXT NOT NULL,
    model       TEXT,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Tesouro Direto (b3/tesouro_direto.py): taxa e preço (PU) de compra e de venda de
-- cada título por dia, do arquivo oficial do Tesouro Transparente. Guarda ~400 dias.
CREATE TABLE IF NOT EXISTS tesouro_daily (
    tipo         TEXT NOT NULL,
    vencimento   DATE NOT NULL,
    data         DATE NOT NULL,
    taxa_compra  DOUBLE PRECISION,
    taxa_venda   DOUBLE PRECISION,
    pu_compra    DOUBLE PRECISION,
    pu_venda     DOUBLE PRECISION,
    PRIMARY KEY (tipo, vencimento, data)
);
CREATE INDEX IF NOT EXISTS ix_tesouro_daily_data ON tesouro_daily (data);

-- Fatos relevantes e comunicados à CVM (b3/cvm_documents.py) das ações da carteira e
-- do swing, com resumo da IA. Fonte: CVM Dados Abertos (IPE). Só insere; nada é apagado.
CREATE TABLE IF NOT EXISTS cvm_documents (
    protocolo          TEXT NOT NULL,
    versao             INTEGER NOT NULL DEFAULT 1,
    cnpj               TEXT NOT NULL,
    empresa            TEXT,
    codigos            TEXT[] NOT NULL,
    categoria          TEXT NOT NULL,
    tipo               TEXT,
    especie            TEXT,
    assunto            TEXT,
    data_referencia    DATE,
    data_entrega       DATE NOT NULL,
    link               TEXT NOT NULL,
    resumo             TEXT,
    resumo_model       TEXT,
    resumido_em        TIMESTAMPTZ,
    resumo_tentativas  INTEGER NOT NULL DEFAULT 0,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (protocolo, versao)
);
CREATE INDEX IF NOT EXISTS ix_cvm_documents_codigos ON cvm_documents USING GIN (codigos);
CREATE INDEX IF NOT EXISTS ix_cvm_documents_entrega ON cvm_documents (data_entrega DESC);
