# Sistema de Análise de Ações: documentação

Este documento descreve o sistema como ele está hoje: o que ele faz, as telas e funcionalidades do app web, o design system (cores, tipografia, componentes), os processos automáticos, o banco de dados e a operação.

> Estado de referência: 02/12/2026, depois da aplicação do pacote visual **tema escuro** (`docs/design/tema-escuro/`): novo design system, logo "Dois picos", painel de mercado, busca de ação e login em duas metades.

---

## Sumário

1. [Visão geral](#1-visão-geral)
2. [Arquitetura](#2-arquitetura)
3. [Processos automáticos (backend)](#3-processos-automáticos-backend)
4. [Banco de dados](#4-banco-de-dados)
5. [App web: acesso e navegação](#5-app-web-acesso-e-navegação)
6. [Telas e funcionalidades](#6-telas-e-funcionalidades)
   - 6.1 [Login](#61-login-login)
   - 6.2 [Painel do dia](#62-painel-do-dia-)
   - 6.3 [Detalhe da ação](#63-detalhe-da-ação-acaocode)
   - 6.4 [Swing Trade](#64-swing-trade-swing)
   - 6.5 [Balões explicativos](#65-balões-explicativos-infotip)
7. [Design system](#7-design-system)
8. [Configuração e deploy](#8-configuração-e-deploy)
9. [Operação e manutenção](#9-operação-e-manutenção)
10. [Limitações conhecidas](#10-limitações-conhecidas)
11. [App mobile (Expo)](#11-app-mobile-expo)

---

## 1. Visão geral

O sistema gera **todo dia útil**, de forma automática, análises de ações da bolsa brasileira (B3) e as exibe num **app web com login**.

| Entrega | O que o usuário vê |
|---|---|
| **Painel do dia** | A última análise de cada ação acompanhada: nota de 0 a 100, recomendação, tendência, pontos de compra, stop e alvo, e um resumo |
| **Detalhe da ação** | O relatório completo: conclusão, plano de entrada e saída, gráfico, indicadores, fundamentos, notícias, composição da nota e histórico |
| **Swing Trade** | Ranking das melhores oportunidades de swing trade entre cerca de 90 ações líquidas, com plano de entrada, stop e alvos validado por IA, e balões que explicam cada termo |

**Fontes e ferramentas:**

| Papel | Tecnologia |
|---|---|
| Dados de mercado | Yahoo Finance (biblioteca `yfinance`; ações da B3 com sufixo `.SA`) |
| Inteligência artificial | Groq, modelo `openai/gpt-oss-120b` (reserva: `openai/gpt-oss-20b`) |
| Banco de dados | PostgreSQL no Neon |
| Execução agendada | GitHub Actions |
| App web | Next.js 16.4 + React 19.3 + Tailwind CSS 4.3, hospedado na Vercel |
| Fontes tipográficas | Geist e Geist Mono (via `next/font/google`) |
| Projeto de referência | [daily_stock_analysis](https://github.com/ZhuLinsen/daily_stock_analysis) (submódulo; usado para ações dos EUA e como modelo do formato de relatório) |

---

## 2. Arquitetura

```mermaid
flowchart LR
    subgraph GH["GitHub Actions · seg–sex 18:30 BRT"]
        A1["b3/analyze_b3.py<br/>Análise diária B3"]
        A2["b3/swing_screener.py<br/>Screener swing trade"]
        A3["daily_stock_analysis<br/>(EUA, opcional)"]
        A4["sync/sync_to_postgres.py"]
        A3 -->|SQLite| A4
    end

    YF[("Yahoo Finance")]
    GQ[("Groq · IA")]
    DB[("Postgres · Neon")]

    YF --> A1 & A2 & A3
    A1 & A2 & A3 <--> GQ
    A1 --> DB
    A2 --> DB
    A4 --> DB

    subgraph VC["Vercel"]
        W["Next.js (web/)<br/>/login · / · /acao/[code] · /swing"]
    end
    DB --> W
    U(("Usuário")) --> W
```

**Princípio:** o processamento pesado (download de dados, cálculo de indicadores, chamadas de IA) roda **fora** da Vercel, no GitHub Actions. O app web só **lê** o Postgres, o que o deixa rápido, barato e sem risco de estourar os limites de tempo das funções serverless.

### Estrutura do repositório

| Caminho | Conteúdo |
|---|---|
| `b3/analyze_b3.py` | Análise diária das ações da B3 (Yahoo Finance + IA, relatório em português) |
| `b3/swing_screener.py` | Screener de swing trade (varredura quantitativa + validação por IA) |
| `b3/market_snapshot.py` | Cotações diárias do Ibovespa, dólar e Brent para o painel de mercado |
| `b3/requirements.txt` | Dependências Python dos scripts da B3 |
| `daily_stock_analysis/` | Submódulo Git do projeto original (não editar) |
| `sync/sync_to_postgres.py` | Copia resultados do daily_stock_analysis (SQLite) para o Postgres |
| `db/schema.sql` | Schema do Postgres (idempotente) |
| `.github/workflows/daily-analysis.yml` | Agendamento diário |
| `web/` | App Next.js publicado na Vercel |
| `web/src/app/` | Rotas: `login/` (com `market-today.tsx`), `page.tsx` (painel), `acao/[code]/`, `swing/`; `globals.css` (design system); `icon.svg` e `apple-icon.png` (ícones) |
| `web/src/components/` | Componentes: `header`, `ui`, `info-tip`, `icons`, `market-panel`, `range-bar`, `stock-search`, `score-badge`, `sparkline`, `price-chart`, `page-skeleton` |
| `web/src/lib/` | `db.ts` (consultas), `types.ts` (tipos dos dados, usados também pelo mobile), `credentials.ts` (checagem de senha), `api-auth.ts` (token Bearer da API), `auth.ts` e `session.ts` (login), `format.ts` (formatação e tons), `glossary.ts` (textos dos balões), `market.ts` (status do pregão) |
| `web/src/app/api/v1/` | API JSON usada pelo app mobile (seção 5.4) |
| `web/src/proxy.ts` | Proteção das rotas (redireciona para `/login` sem sessão) |
| `web/scripts/create-user.mjs` | Cria ou atualiza usuários |
| `mobile/` | App mobile em Expo (seção 11) |
| `docs/SISTEMA.md` | Este documento |
| `docs/design/tema-escuro/` | **Pacote visual atual**: telas em HTML, prévias em PNG, tokens, guia de componentes, logo e ícones |
| `docs/design/` (demais pastas) | Pacote visual anterior, mantido como histórico |

---

## 3. Processos automáticos (backend)

### 3.1 Agendamento diário (GitHub Actions)

Arquivo: `.github/workflows/daily-analysis.yml`

```mermaid
flowchart TD
    T["Gatilho<br/>17:20, 18:30 e 21:00 BRT (seg–sex)<br/>ou execução manual"] --> B3

    subgraph B3["Job b3 (sempre)"]
        S1["Instala b3/requirements.txt"] --> G{"should_run.py<br/>pregão já analisado?"}
        G -- sim --> FIM["Pula os passos (segundos)"]
        G -- não --> S0["market_snapshot.py<br/>(Ibovespa, IFIX, dólar, S&P 500, Brent)"]
        S0 --> S2["analyze_b3.py<br/>(lista B3_STOCK_LIST)<br/>(roda mesmo se o passo anterior falhar)"]
        S2 --> S3["swing_screener.py<br/>(roda mesmo se o passo anterior falhar)"]
        S3 --> S4["company_profiles.py"]
        S4 --> S5["market_close.py<br/>(fechamento do dia)"]
    end

    B3 --> Q{"ENABLE_US == 'true'?"}
    Q -- não --> F["Fim"]
    Q -- sim --> US["Job us<br/>daily_stock_analysis → sync → Postgres"]
    US --> F
```

- **Horários:** 17h20, 18h30 e 21h00 de Brasília, de segunda a sexta. O GitHub atrasa execuções agendadas (já passou de 12 horas); com três horários, ao menos um costuma sair na mesma noite.
- **Trava (`b3/should_run.py`):** o último pregão fechado é a data do último candle diário do Ibovespa no Yahoo; um candle de hoje antes das 17h15 ainda é do pregão aberto. Se a última varredura do swing (`swing_picks.metrics.date`) já é desse pregão, os passos seguintes são pulados e a execução termina em segundos, sem chamar a Groq. Funciona em feriados, porque o último pregão continua sendo o anterior. Se o Yahoo ou o banco falharem, roda por segurança.
- **Forçar:** na execução manual, marque `force_b3` para rodar mesmo com o pregão já analisado.
- **Concorrência:** `concurrency: daily-analysis` impede duas execuções simultâneas.
- **Execução manual:** aba *Actions* → *Análise diária de ações* → *Run workflow*.
- **Ambiente:** `ubuntu-latest`, Python 3.11, `actions/checkout@v5` e `actions/setup-python@v6` (Node.js 24).
- **Duração típica:** cerca de 7 minutos (cotações de mercado ≈ 10 s; análise da B3 ≈ 5–6 min; screener ≈ 1 min).

### 3.2 Análise diária da B3 (`b3/analyze_b3.py`)

Para cada ação da lista (`B3_STOCK_LIST` ou argumentos da linha de comando):

```mermaid
sequenceDiagram
    participant S as analyze_b3.py
    participant Y as Yahoo Finance
    participant G as Groq (IA)
    participant P as Postgres

    S->>Y: PETR4.SA: histórico 1 ano, info (fundamentos), notícias
    Y-->>S: cotações em R$, P/L, ROE, DY, consenso, 8 manchetes
    S->>S: calcula indicadores (MM5/10/20/60, RSI14, MACD, volume, suporte/resistência)
    S->>G: prompt em PT com dados + formato JSON esperado
    G-->>S: JSON (nota, recomendação, textos, dashboard)
    S->>S: monta relatório (IA + dados calculados)
    S->>P: INSERT analyses + UPSERT stock_daily (120 pregões)
    S->>S: pausa (B3_PAUSE_SECONDS, padrão 30s)
```

**Indicadores calculados pelo script** (não pela IA):

| Indicador | Cálculo |
|---|---|
| MM5, MM10, MM20, MM60 | Médias móveis simples do fechamento |
| Alinhamento de alta | MM5 > MM10 > MM20 |
| Desvio da MM5 | (preço ÷ MM5 − 1) × 100 |
| RSI 14 | Média exponencial de Wilder |
| MACD | EMA12 − EMA26; sinal = EMA9 do MACD |
| Volume relativo | Volume do dia ÷ média dos 5 dias anteriores |
| Suporte / resistência | Mínima / máxima dos últimos 20 pregões |
| Variações | 5, 20 e 60 dias; máxima e mínima de 52 semanas |

**O que a IA produz** (em português, formato compatível com o daily_stock_analysis):

- `sentiment_score` (0–100), `trend_prediction`, `operation_advice`, `action` (`buy`/`add`/`hold`/`watch`/`reduce`/`sell`/`avoid`), `confidence_level`
- Textos: resumo, pontos-chave, riscos, justificativa, perspectivas de curto e médio prazo, análises de tendência, técnica, médias, volume, fundamentos, setor, notícias e sentimento
- `dashboard`:
  - `core_conclusion`: sinal, frase-resumo e conselho para quem tem e para quem não tem a ação
  - `battle_plan`: pontos de entrada, stop e alvo, checklist e estratégia de posição
  - `intelligence`: notícias, catalisadores e alertas
  - `phase_decision`: ação imediata, condições a observar e próxima checagem
  - `signal_attribution`: peso de cada fator na nota

**Robustez:**
- Se o modelo principal atingir o limite da Groq, o script espera o tempo indicado (`retry-after`) e tenta de novo, até 3 vezes. Depois disso, passa para o modelo reserva.
- Uma ação com erro não interrompe as demais. O resumo final informa as que falharam.
- A IA recebe a instrução de não inventar dados e de usar "n/d" quando algo faltar.
- `GROQ_API_KEY` e `DATABASE_URL` são lidas sem espaços e quebras de linha nas pontas, para que um secret colado com Enter no final não derrube a execução.

### 3.3 Screener de swing trade (`b3/swing_screener.py`)

```mermaid
flowchart TD
    U["Universo: ~90 ações líquidas<br/>(SWING_UNIVERSE ou lista padrão)"] --> D["Download único no Yahoo Finance<br/>1 ano diário + ^BVSP"]
    D --> L{"Liquidez média 20d<br/>≥ R$ 20 mi/dia?"}
    L -- não --> X["Descarta"]
    L -- sim --> SC["Pontuação 0–100<br/>+ classificação do setup<br/>+ plano de trade"]
    SC --> R["Ordena por nota (desempate: força relativa)<br/>guarda top 30"]
    R --> C{"nota ≥ 55 e<br/>setup ≠ 'Sem setup'?"}
    C -- sim, até 8 --> IA["IA (Groq) + 4 notícias<br/>veredito Operar / Aguardar / Evitar"]
    C -- não --> G
    IA --> G["Grava swing_runs + swing_picks<br/>+ 60 pregões em stock_daily"]
```

**Pontuação (máximo 100):**

| Grupo | Critério | Pontos |
|---|---|---|
| Tendência | Preço > MM50 | 10 |
| | MM20 > MM50 | 10 |
| | MM50 subindo (10 dias) | 5 |
| | Preço > MM200 | 5 |
| Momento | RSI entre 50 e 68 (entre 45–50 ou 68–72: 10) | 20 |
| | MACD positivo e acelerando (só acelerando: 5) | 10 |
| Força relativa | +1 ponto por p.p. acima do Ibovespa em 20 dias (máx. 10) | 10 |
| | Acima do Ibovespa em 60 dias | 10 |
| Setup | Rompimento ou pullback (só tendência de alta: 8) | 20 |
| Penalidades | RSI > 75 | −15 |
| | Preço > 8% acima da MM20 | −15 |

**Setups detectados:**

| Setup | Regra |
|---|---|
| Rompimento com volume | Fechamento acima da máxima dos 20 pregões anteriores **e** volume ≥ 1,3× a média de 20 dias |
| Pullback na MM20 | Tendência de alta (preço e MM20 acima da MM50), preço entre −1% e +3% da MM20 e mínima tocando a MM20 nos últimos 3 pregões |
| Tendência de alta | Tendência de alta e preço acima da EMA9 |
| Sem setup | Nenhum dos anteriores (não vai para a IA) |

**Plano de trade:**

- **Entrada:** último fechamento (preço de referência; a compra real depende do gatilho de entrada da IA).
- **Stop:** o **maior** entre a mínima dos últimos 10 pregões e (preço − 2 × ATR14), ou seja, o mais próximo do preço. Se ficar a menos de 1,5% do preço, usa preço − 1,5 × ATR.
- **R (risco):** entrada − stop.
- **Alvo 1 (2R):** entrada + 2 × R. **Alvo 2 (3R):** entrada + 3 × R.
- **Stop e alvos são por preço, não por prazo.** O prazo estimado é o `horizonte` da IA.
- **Alerta:** stop a mais de 8% do preço gera aviso para reduzir a posição.
- **O plano e o veredito da IA usam o fechamento do pregão anterior** e não mudam durante o dia. A tela compara com o preço de agora (seção 6.4).

**Saída da IA (por ação selecionada):** `veredito` (Operar, Aguardar ou Evitar), `confianca` (Alta, Média ou Baixa), `tese`, `gatilho_entrada`, `gatilho_preco` e `gatilho_volume` (o mesmo gatilho em números), `gestao`, `horizonte`, `riscos[]`, `checklist[]` e as notícias consideradas.

### 3.4 Ações dos EUA (opcional: `daily_stock_analysis` + `sync`)

Desligado por padrão. Com a variável `ENABLE_US=true`, o job `us`:

1. Roda o projeto original (`python main.py --no-market-review --no-notify`) com a Groq como provedor.
2. O projeto grava em SQLite (`daily_stock_analysis/data/stock_analysis.db`).
3. `sync/sync_to_postgres.py` copia `analysis_history` → `analyses` e `stock_daily` → `stock_daily` (upsert; não duplica).

> O projeto original não suporta a B3; por isso existe o analisador próprio da seção 3.2.

### 3.5 Cotações de mercado (`b3/market_snapshot.py`)

Alimenta o painel de mercado do app (cabeçalho das telas e login).

| Indicador | Símbolo no Yahoo | Exibição |
|---|---|---|
| Ibovespa | `^BVSP` | `127.854` (pontos, sem casas decimais) |
| Dólar comercial | `BRL=X` | `R$ 5,41` |
| Petróleo Brent | `BZ=F` | `US$ 68,40` |
| IFIX | `IFIX.SA` | só no fechamento do dia (3.7) |
| S&P 500 | `^GSPC` | só no fechamento do dia (3.7) |

- Baixa 3 meses de cada indicador e grava os **últimos 60 pregões** em `market_daily` (upsert).
- Um indicador com erro não derruba os outros; o script só falha se todos falharem.
- São **cotações de fechamento**, atualizadas uma vez por dia. O app diz isso no rodapé do painel ("Cotações de fechamento de dd/mm").
- O DI futuro aparece no mockup do login, mas não é coletado: o Yahoo Finance não tem essa série de forma confiável.

---

### 3.6 Perfil das empresas (`b3/company_profiles.py`)

Passo do workflow diário, depois do screener. Para cada ação da última varredura sem perfil ou com perfil de mais de 7 dias (`PROFILE_MAX_AGE_DAYS`):

1. busca no Yahoo Finance nome, setor, indústria, descrição, site, funcionários e fundamentos (valor de mercado, P/L, P/VP, ROE, margem líquida, dividend yield, dívida/patrimônio, crescimento da receita, consenso e preço-alvo);
2. pede à Groq um resumo em pt-BR: setor traduzido, "o que a empresa faz" (2 a 3 frases) e 3 a 5 pontos, usando só a descrição e os números do Yahoo;
3. grava em `company_profiles`. Se a IA falhar, mantém o resumo anterior.

Com códigos na linha de comando (`python b3/company_profiles.py EMBJ3`), renova só essas ações. Usado pelo modal "Sobre a empresa" do swing trade.

### 3.7 Fechamento do dia (`b3/market_close.py`)

Último passo do workflow diário. Junta o que já está no banco: a variação do dia do Ibovespa, IFIX, dólar, S&P 500 e Brent (`market_daily`), as 3 maiores altas e quedas entre as ações acompanhadas (`stock_daily` do último pregão) e quantas ações o swing indicou. A Groq escreve 3 a 4 frases **só com esses números** (não calcula, não inventa causa, não recomenda); sem Groq, o script monta o texto sozinho. Grava em `market_close` (um registro por pregão). O S&P 500 pode sair parcial, porque a bolsa americana fecha depois da coleta. `--dry-run` mostra o texto sem gravar.

### 3.8 Fatos relevantes e comunicados da CVM (`b3/cvm_documents.py`)

Workflow `cvm-documents.yml`: segunda a sábado às 08h e segunda a sexta às 20h (Brasília).

1. Ações acompanhadas: códigos com posição aberta em `portfolio_trades` (só o código; nenhum dado de usuário sai do banco) mais as ações da última varredura do swing.
2. Código → CNPJ pela FCA da CVM (`fca_cia_aberta_AAAA.zip`, arquivo `valor_mobiliario`). Código fora da FCA usa outro do mesmo prefixo (PETR4 → PETR3); FII e BDR ficam de fora.
3. Documentos do IPE (`ipe_cia_aberta_AAAA.zip`) entregues nos últimos 7 dias nas categorias Fato Relevante, Comunicado ao Mercado, Aviso aos Acionistas e Relatório Proventos. A CVM atualiza o arquivo uma vez por dia, de madrugada: um documento aparece no dia seguinte.
4. Grava em `cvm_documents` (chave protocolo + versão; só insere).
5. Resume até 30 documentos novos por execução: baixa o PDF (até 10 MB, 20 páginas), extrai o texto com `pypdf` e pede à Groq 3 a 5 frases sem recomendação. PDF escaneado fica sem resumo, só com o link. Até 3 tentativas por documento.

`--dry-run --days 30` lista os documentos sem gravar; códigos na linha de comando limitam a busca a essas ações.

### 3.9 Tesouro Direto (`b3/tesouro_direto.py`)

Workflow `tesouro-direto.yml`: segunda a sábado às 11h (Brasília). Baixa o arquivo oficial `PrecoTaxaTesouroDireto.csv` do Tesouro Transparente (atualizado todo dia útil com o dia anterior) e grava em `tesouro_daily` taxa e PU de compra e de venda de cada título. A primeira carga leva 400 dias; as seguintes, os últimos 15 (upsert, nada é apagado). O JSON do site do Tesouro responde 403 para robôs e não é usado.

### 3.10 Swing de FIIs (`b3/fii_swing.py`)

Passo do `daily-analysis.yml` logo depois do swing de ações. Reaproveita `download`/`evaluate` de `swing_screener.py` (com parâmetros) e grava em tabelas próprias, `fii_swing_runs` e `fii_swing_picks` (as mesmas colunas do swing, mais `fundamentals` JSONB), para não mexer nos leitores do swing de ações.

1. **Universo** (`fii_monthly`, último informe de cada fundo): código XXXX11, público "investidores em geral", patrimônio ≥ R$ 300 mi e ≥ 5 mil cotistas (~130 FIIs).
2. **Yahoo** (1 ano, com proventos): preço real, proventos e histórico **ajustado por proventos** para a análise técnica (a data-ex não vira queda).
3. **Filtro de qualidade obrigatório:** liquidez ≥ R$ 1 mi/dia (20 pregões), P/VP entre 0,70 e 1,15, DY 12m entre 8% e 20%, ≥ 10 pagamentos em 12 meses e VP/cota sem queda > 10% em ~12 meses. Os motivos de reprovação ficam em `params.rejected`.
4. **Nota** = 80% da nota técnica do swing (força relativa contra o **IFIX medido pelo ETF XFIX11**, porque `IFIX.SA` no Yahoo só traz o último dia; limite de "esticado" de 4% acima da MM20) + até 20 pontos de fundamentos: DY ≥ CDI líquido de IR (CDI do BCB × 0,85), P/VP < 1, taxa de administração abaixo da mediana e base de cotistas.
5. **Plano** igual ao das ações (stop na mínima de 10 pregões ou 2×ATR; alvos 2R e 3R). Os 6 melhores com nota ≥ 55 e setup vão para a IA (Groq) com um prompt de FII (segmento, P/VP, DY, último provento, notícias). Guarda os 30 primeiros.

FII oscila pouco: é normal ter dias sem nenhum FII com setup. `--dry-run` mostra o ranking sem chamar a IA nem gravar.

### 3.11 Melhores para dividendos (`b3/dividends.py`)

Workflow próprio, `dividends.yml`: sábados às 10h (Brasília), com rodada manual. Monta um ranking de **renda** (não de swing) e grava em `dividend_runs` (CDI e DYs exigidos) e `dividend_picks` (`kind` = `acao` ou `fii`, nota, preço, DY 12m e 5 anos, preço teto, margem, `why`, `alerts`, `metrics` e `ai` em JSONB). Guarda as 30 últimas rodadas.

1. **Ações** (universo do swing, 6 anos de cotação e proventos do Yahoo + `info`): filtro de liquidez ≥ R$ 5 mi/dia, proventos em ≥ 4 dos 5 últimos anos, DY 12m ≥ 4%, lucro por ação > 0 e payout ≤ 100%. Nota 0–100: DY médio de 5 anos (25), DY 12m (15), constância (15), crescimento dos proventos (10), payout entre 25% e 80% (15), ROE (10) e dívida líquida/EBITDA (10; bancos e seguradoras recebem pontos neutros). Units (código terminado em 11) não têm payout: o Yahoo dá o lucro por ação e o provento por unit.
2. **FIIs** (universo e filtro de qualidade do swing de FIIs): DY 12m contra o CDI líquido (30; DY acima de 1,4× o exigido leva alerta de risco de crédito), estabilidade dos proventos mensais (20), pagamentos em 12 meses (15), P/VP (15), VP preservado (10), liquidez e cotistas (10).
3. **Preço teto ligado ao CDI** (BCB, CDI líquido = CDI × 0,85): ações exigem o maior entre 6% e metade do CDI líquido, e o teto é o menor entre a média de proventos de 3 anos e os 12 meses, dividido pelo DY exigido; FIIs exigem 85% do CDI líquido sobre os proventos de 12 meses. Margem = teto ÷ preço − 1. A tela recalcula a situação ("Abaixo do teto" ≥ 0%, "Perto do teto" até −5%, "Acima do teto") com a cotação ao vivo (`ceilingSituation` em `web/src/lib/dividends.ts`).
4. **IA (Groq)** comenta só os 5 primeiros de cada lista: tese, por que paga, riscos ao provento e o que acompanhar. As contas e o ranking são do sistema.

O Yahoo às vezes falha nos proventos (ex.: KLBN11 sem provento em 12 meses): a ação sai do ranking em vez de ganhar um número inventado. `--dry-run` mostra os rankings e os motivos de reprovação sem chamar a IA nem gravar.

## 4. Banco de dados

Arquivo: `db/schema.sql` (idempotente: `CREATE ... IF NOT EXISTS`). É aplicado automaticamente pelos scripts e pelo `npm run create-user`.

```mermaid
erDiagram
    users {
        serial id PK
        text email UK
        text name
        text password_hash
        timestamptz created_at
    }
    analyses {
        bigserial id PK
        text code
        text name
        int sentiment_score
        text operation_advice
        text trend_prediction
        text analysis_summary
        jsonb raw_result
        float ideal_buy
        float secondary_buy
        float stop_loss
        float take_profit
        timestamptz created_at
    }
    stock_daily {
        text code PK
        date date PK
        float open
        float high
        float low
        float close
        float volume
        float pct_chg
        float ma5
        float ma10
        float ma20
    }
    swing_runs {
        bigserial id PK
        timestamptz created_at
        int universe_size
        int screened
        float ibov_chg20
        text ibov_trend
    }
    swing_picks {
        bigserial id PK
        bigint run_id FK
        int rank
        text code
        text setup
        int score
        float entry
        float stop
        float target
        float target2
        bool selected
        jsonb metrics
        jsonb ai
    }
    market_daily {
        text symbol PK
        date date PK
        float open
        float high
        float low
        float close
        float volume
    }
    swing_runs ||--o{ swing_picks : contem
    analyses }o..o{ stock_daily : "mesmo code"
```

| Tabela | Escrita por | Lida por | Observação |
|---|---|---|---|
| `users` | `npm run create-user` | Login | Senha com bcrypt (custo 12) |
| `analyses` | `analyze_b3.py`, `sync_to_postgres.py` | Painel, Detalhe | Uma linha por análise; `UNIQUE (code, created_at)`; relatório completo em `raw_result` (JSONB) |
| `stock_daily` | os três scripts | Gráfico e minigráficos | Chave `(code, date)`; upsert |
| `swing_runs` | `swing_screener.py` | Swing Trade | Uma linha por varredura |
| `swing_picks` | `swing_screener.py` | Swing Trade | Top 30 da varredura; `selected = true` para as revisadas pela IA |
| `market_daily` | `market_snapshot.py` | Painel de mercado, login | Chave `(symbol, date)`; upsert; 60 pregões por indicador |

**Diferenciação de mercado:** análises da B3 têm `raw_result.currency = "BRL"` e `raw_result.market = "br"`. O app usa isso para exibir **R$**; sem esse campo, exibe **US$**.

**Consultas do app (`web/src/lib/db.ts`):**

| Função | O que busca |
|---|---|
| `getLatestAnalyses()` | Última análise de cada ação (`DISTINCT ON (code)`), ordenada pela nota |
| `getAnalysesForCode(code)` | Até 30 análises da ação, mais recente primeiro |
| `getDailyBars(code)` | 60 últimos pregões da ação (gráfico do detalhe) |
| `getSparklines(dias)` | Fechamentos recentes de todas as ações (30 no painel, 60 no swing) |
| `getLatestSwing()` | Varredura mais recente e seus 30 itens |
| `getMarket(dias)` | Ibovespa, dólar e Brent: último fechamento, variação contra o pregão anterior, mínima, máxima e série (30 ou 60 pregões). Vazio se a tabela ainda não existe |
| `findUserByEmail(email)` | Usuário para o login |

---

## 5. App web: acesso e navegação

### 5.1 Mapa de rotas

| Rota | Protegida | Conteúdo |
|---|---|---|
| `/login` | Não | Formulário de login |
| `/` | Sim | Painel do dia |
| `/acao/[code]` | Sim | Detalhe da ação; sem análise da IA, ficha com dados do Yahoo (código que o Yahoo não conhece → 404) |
| `/swing` | Sim | Swing Trade |
| `/terras-raras` | Sim | Terras raras × empresas (seção 6.6) |
| `/assistente` | Sim | Redireciona para `/` (o assistente abre pelo botão flutuante) |
| `/carteira` | Sim | Carteira / playbook (seção 6.8) |

As páginas protegidas usam **prerender parcial**: o esqueleto é estático e os dados chegam por streaming dentro de `<Suspense>`, com `PageSkeleton` enquanto carregam (modo `cacheComponents` do Next.js 16).

### 5.2 Fluxo de autenticação

```mermaid
sequenceDiagram
    actor U as Usuário
    participant PX as proxy.ts
    participant L as /login (Server Action)
    participant DB as Postgres
    participant PG as Página protegida

    U->>PX: GET /
    PX->>PX: lê cookie "session" e valida JWT
    alt sem sessão válida
        PX-->>U: 307 → /login
        U->>L: envia e-mail + senha
        L->>DB: SELECT users WHERE email
        L->>L: bcrypt.compare (também roda com hash fictício se o e-mail não existe)
        alt credenciais inválidas
            L-->>U: "E-mail ou senha inválidos."
        else válidas
            L-->>U: Set-Cookie session=JWT (7 dias) → redirect /
        end
    else sessão válida
        PX->>PG: segue
        PG->>PG: requireUser() valida o JWT de novo
        PG->>DB: consultas
        PG-->>U: HTML com dados
    end
```

| Item | Implementação |
|---|---|
| Sessão | JWT HS256 assinado com `AUTH_SECRET` (biblioteca `jose`), expira em 7 dias |
| Cookie | `session`, `httpOnly`, `sameSite=lax`, `secure` em produção |
| Dupla checagem | `proxy.ts` faz a verificação rápida (só cookie); cada página chama `requireUser()` antes de ler dados |
| Login já autenticado | Acessar `/login` com sessão válida redireciona para `/` |
| Enumeração de e-mails | Mesma mensagem e mesmo custo de bcrypt para e-mail inexistente ou senha errada |
| Logout | Botão **Sair** (Server Action `logout`) apaga o cookie e redireciona para `/login` |
| Cadastro | Fechado: usuários são criados pelo administrador com `npm run create-user` |

### 5.3 Navegação

```mermaid
flowchart LR
    LG["/login"] -->|login ok| P["/ Painel"]
    P -->|clique no card ou no código da tabela| D["/acao/[code]"]
    D -->|← Voltar ao painel| P
    P <-->|menu do topo| S["/swing"]
    P & D & S -->|Sair| LG
```

**Cabeçalho (`Header`)**, presente em todas as telas protegidas:

- **Logo "Dois picos"** (32 px) com o nome em duas linhas ("Análise" / "de Ações"), que leva ao painel.
- **Menu em pílulas:** **Painel** e **Swing Trade**. O item ativo tem fundo `surface-2`, texto em negrito e `aria-current="page"`. O detalhe da ação marca **Painel** como ativo.
- **Busca de ação** ("Buscar ação, ex.: VALE3"): sugere até 8 papéis de **toda a B3** (ações, units, FIIs, Fiagros, FI-Infra e ETFs; BDRs ficam de fora) pelo código ou pelo nome, sem diferenciar acentos. As ações com análise diária da IA vêm primeiro, com a etiqueta "Análise IA"; as outras mostram o tipo. O catálogo (`web/src/lib/b3-tickers.json`, ~1.075 códigos da lista pública da brapi.dev) chega por `GET /api/v1/tickers` no primeiro foco do campo e fica 1 dia no navegador; a ordem e o filtro ficam em `lib/ticker-search.ts` (web e app). Para atualizar a lista: `node web/scripts/update-tickers.mjs` e commit. Setas navegam, Enter abre a sugestão destacada ou o código digitado e Esc fecha.
- À direita: **status do pregão** (bolinha âmbar "Pregão encerrado" ou verde "Pregão aberto"), **avatar** com as iniciais do usuário e botão **Sair**.
- **No celular**, a busca ocupa uma linha própria e o status mostra só a bolinha.

**Status do pregão (`lib/market.ts`):** aberto de segunda a sexta, das 10:00 às 17:00 de Brasília; fora disso, encerrado, com a informação de quando reabre ("hoje", "amanhã" ou "segunda às 10:00"). Feriados da B3 não são considerados.

### 5.4 API v1 (usada pelo app mobile)

Rotas JSON em `web/src/app/api/v1/`, publicadas junto com a web na Vercel. O `proxy.ts` não intercepta `/api`; cada rota faz a própria checagem. O token é o **mesmo JWT** da web (mesmo `AUTH_SECRET`, 7 dias), enviado no cabeçalho `Authorization: Bearer <token>`. Todas respondem com `Cache-Control: no-store`.

| Rota | Acesso | Retorno |
|---|---|---|
| `POST /api/v1/auth/login` | Pública | `{ token, user }`. Corpo `{ email, password }`. Erros: 400 "Informe e-mail e senha.", 401 "E-mail ou senha inválidos." |
| `GET /api/v1/me` | Token | `{ user }` |
| `GET /api/v1/market-today` | Pública | Status do pregão, Ibovespa/dólar/Brent (60 pregões) e, por ação, só código, nome, preço, variação, moeda e 30 fechamentos (o mesmo que o login da web mostra) |
| `GET /api/v1/dashboard` | Token | Status, mercado, última análise de cada ação e minigráficos de 30 dias |
| `GET /api/v1/stocks/[code]` | Token | Status, mercado, histórico de análises (até 30) e últimos 60 pregões. 404 "Ação não encontrada." |
| `GET /api/v1/swing` | Token | Status, mercado, última varredura com as escolhas, minigráficos de 60 dias e `live` (cotação de agora por código) |
| `GET /api/v1/portfolio` | Token ou cookie | Carteira do usuário logado: `open` (posições com cotação, plano, `status`, dias e semanas), `closed`, `trades` e `totals` |
| `POST /api/v1/portfolio/trades` | Token ou cookie | Lança compra ou venda `{ code, side, qty, price, traded_at, note? }`. 400 para dados inválidos, data futura ou venda maior que a posição. A primeira compra do ciclo cria o plano sugerido |
| `POST /api/v1/portfolio/trades/[id]/revoke` | Token ou cookie | Anula um lançamento (grava `revoked_at`; nada é apagado). 400 se uma venda posterior ficar maior que a posição |
| `PUT /api/v1/portfolio/plans/[code]` | Token ou cookie | Edita `stop`, `alvo1`, `alvo2`, `prazo_pregoes`; o plano vira "manual" |
| `POST /api/v1/portfolio/plans/[code]/refresh` | Token ou cookie | Recalcula o plano (swing do dia ou volatilidade) |
| `POST /api/v1/assistant` | Token ou cookie | Assistente de IA. Corpo `{ messages: [{ role, content }] }` (só a conversa desta sessão; nada é salvo). Devolve `{ reply, tools }` com os resultados das ferramentas usadas. 400 conversa inválida ou mensagem acima de 2.000 caracteres; 429 limite de 20 perguntas por hora ou Groq ocupada; 503 sem `GROQ_API_KEY` |
| `GET /api/v1/companies/[code]` | Token | `{ profile }` com `info` (dados do Yahoo) e `summary` (resumo da IA). 404 "Perfil ainda não gerado." |
| `GET /api/v1/terras-raras` | Token | Base de terras raras: `elements` (com os vínculos de cada um), `companies`, `unspecified` (vínculos sem elemento detalhado), `notes` e `verificadoEm`. Ações da B3 trazem `quote` (preço de agora e nota da análise diária) |

Sem token ou com token inválido/vencido, as rotas protegidas respondem **401** "Sessão expirada. Entre novamente.". O login da API usa a mesma função do login web (`lib/credentials.ts`), com a mesma proteção contra enumeração de e-mails.

---

## 6. Telas e funcionalidades

Regras que valem para todas as telas:
- **Todo campo é opcional.** Valores ausentes aparecem como "—" e blocos sem dados não são exibidos. Por isso as mesmas telas servem aos relatórios da B3 e dos EUA.
- **Aviso no rodapé:** cada tela protegida termina com um aviso centralizado de que o conteúdo é gerado por IA e não é recomendação de investimento.
- **Moeda:** R$ para ações da B3 e US$ para as dos EUA.

### 6.1 Login (`/login`)

Tela dividida em duas metades (no celular, empilhadas: formulário primeiro).

```
┌───────────────────────────────┬──────────────────────────────────────────┐
│ [logo] Análise                │ Mercado de hoje   ● Pregão encerrado,    │
│        de Ações               │                     fechamento de dd/mm  │
│                               │ Ibovespa                                 │
│   Entrar                      │ 127.854 [+0,42%]          ~~gráfico~~    │
│   Acesse o painel do dia...   │ Mín. 126.902 · Máx. 128.115              │
│  ┌─────────────────────────┐  │ [Dólar R$ 5,41 −0,18%] [Brent US$ 68,40] │
│  │ E-mail  [____________]  │  │ ┌Ações acompanhadas · 5 em alta, 7 em queda┐
│  │ Senha   [____________]  │  │ │Ação        30 dias   Preço      Dia     │
│  │ [ⓘ E-mail ou senha...]  │  │ │WEGE3 WEG   ~~~~    R$ 52,18  [+1,42%]   │
│  │ [        Entrar      ]  │  │ └─────────────────────────────────────────┘
│  └─────────────────────────┘  │ Cotações de fechamento de dd/mm.         │
│ Acesso restrito...            │ Fonte: Yahoo Finance.                    │
└───────────────────────────────┴──────────────────────────────────────────┘
```

| Elemento | Detalhe |
|---|---|
| Metade esquerda | Logo com nome (40 px), título **Entrar** (32 px), subtítulo "Acesse o painel do dia com as análises das suas ações.", formulário e, no rodapé, "Acesso restrito. Usuários são criados pelo administrador." |
| Formulário | Cartão com os campos **E-mail** e **Senha** (`.input`, raio 10, foco com borda e anel verdes) |
| Botão | **Entrar** (`.btn-primary`, 44 px, largura total). Durante o envio mostra "Entrando…" e fica desabilitado |
| Erro | Caixa `.alert-error` com ícone de alerta e `role="alert"`. Mensagens: "Informe e-mail e senha." ou "E-mail ou senha inválidos." |
| Metade direita: "Mercado de hoje" | Status do pregão com a data do fechamento; Ibovespa em destaque (44 px), variação, mínima e máxima e gráfico de 60 pregões; cartões de Dólar e Brent; tabela **Ações acompanhadas** (código, nome, minigráfico de 30 dias, preço e pílula da variação, ordenada da maior para a menor alta, com o resumo "N em alta, M em queda"); nota "Cotações de fechamento de dd/mm. Fonte: Yahoo Finance." |

**Visibilidade:** o painel da direita é **público**: aparece antes do login. Qualquer pessoa com o link vê quais ações são acompanhadas e seus preços (decisão do produto). Ele carrega em streaming (`<Suspense>`), então o formulário aparece na hora; sem dados no banco, o painel fica vazio e o login continua funcionando.

### 6.2 Painel do dia (`/`)

**Fonte de dados:** a última análise de cada ação, ordenada pela nota (maior primeiro), e os 30 últimos fechamentos de cada ação.

```
┌ Header (Painel ativo) ──────────────────────────────────────────────┐
│ Painel do dia                          Atualizado em dd/mm/aaaa hh:mm│
│ ┌Ações analisadas┐┌Nota média [Lateral]┐┌Maior nota┐┌Menor nota┐     │
│ (Comprar: 3) (Manter: 2) (Observar: 7) (Reduzir: 2)                  │
│ ┌Card PETR4──────────────┐┌Card WEGE3───────────┐┌Card ...────────┐ │
│ │PETR4          R$ 44,02 ││                     ││                │ │
│ │Petrobras        -0,98% ││                     ││                │ │
│ │~~~ minigráfico 30d ~~~ ││                     ││                │ │
│ │[55] Lateral   [Manter] ││                     ││                │ │
│ │Tendência·Confiança·Médias                     ││                │ │
│ │Frase-resumo (3 linhas) ││                     ││                │ │
│ │Compra  Stop  Alvo      ││                     ││                │ │
│ │Suporte Resist. Volume  ││                     ││                │ │
│ │Posição sugerida: ...   ││                     ││                │ │
│ └────────────────────────┘└─────────────────────┘└────────────────┘ │
│ ┌Comparativo ─────────────────── Potencial = (alvo − preço) ÷ preço┐│
│ │Ação Preço Dia Mín–Máx Nota Recomendação Tendência Compra Stop    ││
│ │Alvo Potencial                                                    ││
│ └──────────────────────────────────────────────────────────────────┘│
│ Aviso de IA                                                          │
└─────────────────────────────────────────────────────────────────────┘
```

| Bloco | Conteúdo |
|---|---|
| Título | "Painel do dia" com "Atualizado em" (data e hora da análise mais recente) e, à direita, o **painel de mercado**: status do pregão, data do fechamento e Ibovespa, dólar e Brent com variação e minigráfico. O painel só aparece quando há cotações no banco |
| KPIs (2 colunas no celular, 4 a partir de 768 px) | **Ações analisadas**, **Nota média** (com pílula da faixa: Forte alta, Alta, Lateral ou Baixa), **Maior nota** e **Menor nota** (número na cor da faixa e código da ação) |
| Contadores por recomendação | Pílulas coloridas com quantas ações estão em Comprar, Manter, Observar, Reduzir, Vender, Evitar ou Alerta, sempre nessa ordem |
| Cards das ações | Um por ação, ordenados pela nota (detalhes abaixo) |
| Comparativo | Tabela com todas as ações; a coluna **Potencial** = (alvo − preço) ÷ preço |
| Estado vazio | "Nenhuma análise ainda", com a instrução de rodar o workflow no GitHub Actions |

**Card de ação** (o card inteiro é um link para o detalhe; no hover, a borda fica verde `--pos`):

| Parte | Conteúdo |
|---|---|
| Topo | Código (mono, negrito) e nome da empresa; à direita, preço e variação do dia (verde ou vermelho) |
| Minigráfico | 30 pregões, 40 px de altura; `--pos` se o período subiu, `--neg` se caiu |
| Nota e ação | Selo da nota com rótulo da faixa e, à direita, pílula da recomendação (Comprar, Manter etc.) |
| Etiquetas | **Tendência:** texto da IA · **Confiança:** Alta, Média ou Baixa · "Médias alinhadas (alta)" ou "Médias sem alinhamento" |
| Resumo | Frase-resumo da IA, limitada a 3 linhas |
| Níveis | Grade de 3 colunas: **Compra**, **Stop** (vermelho), **Alvo** (verde); **Suporte**, **Resistência**, **Volume** (relativo, ex. 1,30×) |
| Posição | "Posição sugerida: ..." quando a IA informar |

**Comparativo:** colunas Ação (link sublinhado para o detalhe), Preço, Dia, Mín–Máx do dia, Nota (selo colorido), Recomendação (pílula), Tendência, Compra, Stop (vermelho), Alvo (verde) e Potencial (verde ou vermelho, em negrito). A tabela tem largura mínima de 760 px e rola na horizontal em telas estreitas.

**Grade dos cards:** colunas automáticas de no mínimo 340 px. Isso dá 1 coluna no celular, 2 em telas médias e 3 em telas largas.

**Fechamento do dia** (`components/market-close-card.tsx`): card logo abaixo do título com a variação do dia dos índices, o texto do fechamento (3.7) e as maiores altas e quedas entre as ações acompanhadas. Some enquanto `market_close` estiver vazia.

### 6.3 Detalhe da ação (`/acao/[code]`)

**Comunicados à CVM:** no fim da página, os fatos relevantes e comunicados dos últimos 6 meses (3.8), com o resumo ao clicar e o link do PDF. Só há documentos das ações da carteira e do swing.


**Fonte de dados:** até 30 análises da ação (a mais recente é a principal) e 60 pregões de cotações.

**Ficha de papel sem análise da IA** (`components/stock-sheet-view.tsx`, dados de `lib/stock-sheet-server.ts`): a análise diária cobre poucas ações; qualquer outro código da B3 abre uma ficha só com dados públicos do Yahoo Finance (~15 min de atraso), sem nota nem recomendação, e com um aviso dizendo isso. Traz preço, variação do dia, faixas do dia e de 52 semanas, gráfico de 1 ano com MM5/10/20, desempenho (5, 20 e 60 pregões, 12 meses, liquidez média de 20 pregões), indicadores (valor de mercado, P/L, P/VP, LPA, VPA, ROE, margens, dívida/patrimônio, payout, crescimento da receita, beta e preço-alvo, cada um com balão), proventos de 12 meses (DY, total, pagamentos e a lista de 2 anos), "Sobre a empresa" (resumo em pt-BR de `company_profiles` quando existe, senão a descrição do Yahoo em inglês) e comunicados à CVM. Em FIIs e ETFs, P/L, LPA, ROE e margens não aparecem (só DY, P/VP e VP por cota); em units, um aviso lembra que o Yahoo pode misturar valores por ação e por unit. Quando o histórico de proventos do Yahoo vem vazio, o DY usa o total de 12 meses informado por ele. Os fundamentos vêm do `quoteSummary` do Yahoo (cookie + crumb, renovado sozinho); falha neles não derruba a ficha. Cache de 10 minutos por código. Código que o Yahoo não conhece → 404. A API `GET /api/v1/stocks/[code]` devolve a mesma ficha em `sheet` (com `history` vazio), e o app mostra a mesma tela.

Ordem das seções:

| # | Seção | Conteúdo |
|---|---|---|
| 1 | Voltar | Link "← Voltar ao painel" |
| 2 | Cabeçalho | Código (`.ticker`, Mono 40 px) e nome da empresa; etiquetas de **setor** e **tipo do papel** (final 3 = ação ordinária, 4/5/6 = preferencial, 11 = unit); data e hora da análise e o modelo de IA. À direita, o **cartão de preço**: "Fechamento de dd/mm", preço (36 px), pílula da variação e variação em R$ "no dia"; **faixa do dia** (mínima–máxima, com o volume) e **faixa de 52 semanas** (com "% da faixa"), cada uma com trilho e marcador na posição do preço; Ibovespa, dólar e Brent; nota de fechamento e quando o pregão reabre |
| 3 | Conclusão (≈ 2/3 da largura) | Selo grande da nota com a faixa e a legenda "nota de 0 a 100", pílula da recomendação, além de **Recomendação**, **Tendência** e **Confiança**. Abaixo, a frase-resumo em destaque (`.lead`, 18 px, fundo `surface-2`), o resumo completo e as caixas **"Se você não tem a ação"** e **"Se você já tem a ação"** |
| 4 | Pontos de entrada e saída (≈ 1/3) | **Compra ideal**, **Compra secundária**, **Stop loss** (vermelho) e **Alvo** (verde). Mostra a **barra de risco × potencial** (trecho vermelho proporcional à queda até o stop, verde à alta até o alvo, com "Risco −x%", "Potencial +y%" e "Relação risco/retorno de 1 : z"), e os textos **Posição sugerida**, **Plano de entrada** e **Controle de risco** |
| 5 | Gráfico (≈ 2/3) | "Gráfico · N pregões": linha de fechamento (com marcador no último pregão), MM5 e MM20; linhas tracejadas de **Alvo** (verde), **Compra** (cinza) e **Stop** (vermelho) com o valor à direita; datas inicial e final e legenda no cabeçalho. Sem níveis, mostra 3 linhas de grade com o preço |
| 6 | Pregão e Indicadores (≈ 1/3) | **Pregão:** abertura, máxima, mínima, fechamento anterior, amplitude e volume. **Indicadores:** MM5, MM10, MM20, MM60, desvio da MM5, força da tendência (Forte, Moderada ou Fraca), suporte, resistência, RSI 14, MACD, volume relativo, variações de 5, 20 e 60 dias, e máxima e mínima de 52 semanas. Indicadores sem valor são omitidos |
| 7 | Checklist · O que fazer agora · Composição da nota | **Checklist da operação:** itens com selo ✓ verde, ! âmbar ou ✕ vermelho. **O que fazer agora:** ação imediata, próxima checagem e condições a acompanhar. **Composição da nota:** barras com o peso de Técnicos, Fundamentos, Mercado e Notícias, o sinal mais forte de alta e de baixa, e o ajuste de nota com o motivo (quando houver) |
| 8 | Fundamentos e Manchetes (**B3**) | **Fundamentos** (com etiqueta "B3"): setor, indústria, valor de mercado, P/L, P/L projetado, P/VP, ROE, dividend yield, consenso dos analistas e preço-alvo médio. **Manchetes:** título, data e veículo |
| 9 | Notícias e resultados · Catalisadores e alertas | Últimas notícias, sentimento (pílula Positivo, Neutro ou Negativo + texto) e perspectiva de resultados. Catalisadores positivos (marcador verde), alertas de risco (marcador vermelho) e limitações dos dados |
| 10 | Textos do relatório | Até 16 cartões: pontos-chave, justificativa, riscos, curto prazo, médio prazo, tendência, análise técnica, médias móveis, volume, padrões de candles, fundamentos, destaques da empresa, setor, notícias, sentimento do mercado e temas em alta. Os vazios não aparecem |
| 11 | Histórico de análises | Tabela com data, nota (selo), recomendação, tendência, compra, stop e alvo (largura mínima de 680 px) |

**Layout:** os pares das seções 3–4 e 5–6 ficam lado a lado em telas largas e empilham em telas estreitas (blocos flexíveis com base de 560 px e 320 px). As seções 7, 8 e 9 usam grades automáticas.

### 6.4 Recomendações (`/recomendacoes`, antigo `/swing`)

A aba "Swing Trade" virou **Recomendações**, com o seletor **Ações · swing trade** e **Fundos imobiliários · swing** (`?tipo=fiis`). `/swing` redireciona para cá (`redirects` em `next.config.ts`), levando os filtros. A API é a mesma: `GET /api/v1/swing?tipo=fiis`. No app, a aba se chama "Recomend." (a rota continua `swing`) e tem o mesmo seletor. No modo FIIs: KPIs do universo e do IFIX, explicação do filtro de qualidade, cartões com P/VP, DY 12m, pagamentos, VP em 12 meses, último provento, segmento e cotistas, e colunas P/VP, DY e segmento no ranking. Sem FII com setup, a tela avisa e mostra o ranking de quem passou no filtro. Comprar um FII que está no swing de FIIs copia o plano de lá para a Carteira (`suggestPlan`). O assistente consulta pelo `ranking_swing` com `tipo: "fiis"`. O terceiro seletor, **Dividendos · ações e FIIs** (`?tipo=dividendos`; API `GET /api/v1/dividends`), mostra o ranking semanal de renda (seção 3.11): KPIs de CDI e DY exigido, cartões dos 5 melhores de cada lista com preço agora contra o teto, minigráfico de proventos, métricas com balões, tese e riscos da IA e botão Comprar, mais a tabela completa. Na Carteira, a posição que está no ranking ganha a etiqueta "Boa pagadora" (web e app), e o assistente responde pela ferramenta `dividendos`. O que segue descreve o modo Ações.

**Fonte de dados:** a varredura mais recente, com seus 30 itens, e 60 pregões por ação para os minigráficos.

```
┌ Header (Swing Trade ativo) ─────────────────────────────────────────┐
│ Swing Trade · B3                       Varredura de dd/mm/aaaa hh:mm│
│ ┌Ações varridas┐┌Passaram no filtro┐┌Avaliadas pela IA [n Operar]┐┌Ibovespa (20 dias)┐
│ ▸ Como as ações são escolhidas (expansível)                         │
│ ┌Card #1 CXSE3 [Pullback na MM20]──────┐┌Card #2 ...──────────────┐ │
│ │Caixa Seguridade          [Aguardar]ⓘ││                          │ │
│ │                 Nota 90 · conf. média││                          │ │
│ │~~~~~~~~~~ minigráfico 60d ~~~~~~~~~~││                          │ │
│ │[Entrada][Stop -5,9%][Alvo 1 (2R)][Alvo 2 (3R)]                  │ │
│ │RSI · ATR · vs Ibov · Liquidez · Volume · dist. MM20 · Horizonte │ │
│ │Tese (IA)                            ││                          │ │
│ │[Gatilho de entrada][Gestão]         ││                          │ │
│ │▸ Checklist, riscos e sinais         ││                          │ │
│ └─────────────────────────────────────┘└──────────────────────────┘ │
│ ┌Ranking completo (top 30) ──────────── Desempate por força relativa┐│
│ │# Ação Setup Nota Preço Stop Alvo2R Risco RSI vsIbov Liquidez IA ││
│ └─────────────────────────────────────────────────────────────────┘ │
│ Aviso de risco                                                      │
└─────────────────────────────────────────────────────────────────────┘
ⓘ = termo com balão explicativo (sublinhado pontilhado)
```

| Bloco | Conteúdo |
|---|---|
| Título | "Swing Trade · B3" com a data e hora da varredura e, à direita, o **painel de mercado** (o mesmo do painel do dia) |
| KPIs | **Ações varridas** (universo de ações líquidas), **Passaram no filtro** (liquidez ≥ R$ 20 mi/dia), **Avaliadas pela IA** (nota ≥ 55 e com setup, com pílula "n Operar") e **Ibovespa (20 dias)** (variação em % e posição frente à MM50) |
| "Como as ações são escolhidas" | Seção expansível (`<details>`) com quatro explicações: **Pontuação (0–100)**, **Setups**, **Stop e alvos** (inclui que stop e alvos valem por preço, não por prazo) e **Tamanho da posição**: quantidade = (capital × 1%) ÷ (entrada − stop) |
| Cards das ações avaliadas | Uma por ação revisada pela IA, em 1 coluna até 1024 px e em 2 colunas acima disso (detalhes abaixo) |
| Ranking completo | As 30 melhores notas, incluindo as que não foram à IA (coluna IA com "—"); largura mínima de 900 px |
| Estado vazio | "Nenhuma varredura ainda" |
| Aviso | "Swing trade envolve risco de perda. Critérios técnicos sem backtest e vereditos gerados por IA. Não é recomendação de investimento." |

**Card da ação avaliada:**

| Parte | Conteúdo |
|---|---|
| Topo | Posição no ranking (#1), código, etiqueta do setup e nome da empresa. À direita, pílula do veredito (**Operar** verde, **Aguardar** âmbar, **Evitar** vermelho), nota e confiança |
| Minigráfico | 60 pregões, 44 px de altura |
| Níveis | **Entrada**, **Stop** (% em vermelho), **Alvo 1 (2R)** e **Alvo 2 (3R)** (% em verde), com o valor em R$ e a distância até o preço atual |
| Etiquetas técnicas | RSI, ATR, vs Ibov, Liquidez, Volume, dist. MM20 e Horizonte |
| Tese (IA) | 2 a 3 frases explicando o porquê |
| Caixas | **Gatilho de entrada** (condição objetiva para comprar) e **Gestão** (como conduzir depois de entrar) |
| Expansível | "Checklist, riscos e sinais": checklist da IA, riscos, sinais a favor (com os alertas técnicos marcados "Atenção:") e notícias consideradas |

**Ranking completo:** colunas #, Ação, Setup, Nota (selo), Preço, **Agora**, **Entrada até**, Stop (vermelho), Alvo 2R (verde), **Saída em N preg.**, **Sem perda acima**, **G/R em N preg.**, Risco (%), RSI, vs Ibov (verde ou vermelho), Liquidez (compacta, ex. 25,3 mi), IA (pílula do veredito), **Gatilho** e **Situação**. A legenda mostra a data do fechamento usado no plano e o horário da cotação de agora.

**Preço de agora e situação** (`web/src/lib/swing.ts`, código puro usado também pelo app; cotações em `web/src/lib/live-quotes.ts`):

- **Agora:** cotação do pregão atual pela API de gráficos do Yahoo Finance, com cerca de 15 minutos de atraso. Cada ação fica 5 minutos em cache no servidor (`'use cache'` + `cacheLife`). Se o Yahoo falhar, a tela mostra só a varredura.
- **Entrada até:** maior preço de compra que mantém ganho de pelo menos 1,5× o risco até o alvo 1: `(alvo 1 + 1,5 × stop) ÷ 2,5`. Ex.: ABEV3 com stop R$ 15,65 e alvo R$ 16,61 → R$ 16,03. A constante é `MIN_ENTRY_RR`.
- **Situação**, só para ações com setup:

| Situação | Quando | Cor |
|---|---|---|
| Na zona de entrada | Entre o stop e o "Entrada até" | Verde forte com veredito Operar; verde claro nos demais |
| Esticada | Acima do "Entrada até": o ganho até o alvo 1 fica pequeno perto do risco | Âmbar |
| Alvo 1 atingido | Preço no alvo 1 ou acima: a oportunidade do plano passou | Âmbar |
| Stop atingido | Preço no stop ou abaixo: setup invalidado | Vermelho |

- **Gatilho**, só para ações com veredito Operar ou Aguardar. Lê o preço e o volume do gatilho da IA (campos `gatilho_preco` e `gatilho_volume`; nas varreduras antigas, extraídos do texto "fechamento acima de R$ X com volume >= Nx da média 20d") e compara com a cotação de agora e com o volume do dia contra a média dos 20 pregões anteriores (Yahoo, mesma chamada da cotação):

| Gatilho | Quando |
|---|---|
| Momento de entrada | Preço acima do gatilho e na zona de entrada. Com o pregão aberto é provisório ("confirme perto das 17h"); com o pregão encerrado, exige também o volume pedido |
| Falta R$ X | Preço abaixo do gatilho |
| Atingido, mas esticada | Passou do gatilho, mas também do "Entrada até" |
| Sem volume | Pregão encerrado acima do gatilho, com volume abaixo do pedido |
| Aguardando pregão | Ainda não houve pregão depois da varredura |
| Setup invalidado | Preço no stop ou abaixo |

  O volume do Yahoo para a B3 pode diferir um pouco do oficial; use como referência.
- **Filtros do ranking** (na web ficam no endereço, ex. `/swing?ia=operar&prazo=3&ordem=prazo`; no app, em botões): IA (Todas, Operar, Aguardar), Gatilho (Todos, Momento de entrada), Prazo (2, 3, 5 ou 10 pregões; padrão 3) e Ordem (Ranking ou Melhor no prazo). A regra fica em `swingRows()` (`web/src/lib/swing.ts`), a mesma para web e app.
- **Prazo** (`horizonPlan()`), para quem quer entrar e sair num número fixo de pregões (ex.: comprar segunda e vender quarta = 3):
  - **Preço de compra considerado:** o maior entre a cotação de agora e o preço do gatilho, porque abaixo do gatilho não se compra.
  - **Saída em N preg.:** o alvo 1 se ele cabe na oscilação típica do prazo (ATR × √N, verde); senão, até onde essa oscilação costuma chegar. É estimativa de alcance, não previsão de alta.
  - **Sem perda acima:** preço de compra + custos estimados da B3 (`ROUND_TRIP_COST` = 0,06% ida e volta, sem corretagem; ajustar se a corretora cobrar).
  - **G/R em N preg.:** ganho até a saída no prazo ÷ risco até o stop. Verde a partir de 1,5×; vermelho abaixo de 1×.
  - **Melhor no prazo:** etiqueta na ação com veredito Operar de maior G/R no prazo entre as exibidas (sem stop ou alvo atingido). Âmbar quando mesmo a melhor fica abaixo de 1×.
- **Card:** bloco "Agora" com o preço, a variação contra a entrada, o horário da cotação, a situação, o "Entrada até", o ganho/risco ao preço de agora e uma frase explicando, e a linha "Gatilho de entrada" com a etiqueta acima. Abaixo da entrada, a frase avisa que o ganho/risco alto vem da proximidade do stop, não de força. Embaixo do veredito aparece "com o fechamento de dd/mm".

### 6.6 Terras Raras (`/terras-raras`)

Mostra o ecossistema de terras raras do Brasil: cada elemento, para que serve e quais empresas se ligam a ele.

- **Base curada** em `web/src/lib/terras-raras/`:
  - `elementos.ts`: os 17 elementos (grupo leve/pesada, resumo, usos, etiquetas de uso, por que importa) e as notas gerais ("O Brasil nas terras raras", "E as baterias?"). Texto educativo, puro, compartilhado com o app.
  - `vinculos.json`: `empresas` (nome, controladora, ticker, bolsa, `naB3`, projeto, resumo, fonte opcional) e `vinculos` (empresa, elementos, tipo, detalhe, `fonte {url, titulo, data}`, `conferido`, `verificadoEm`, `revogadoEm?`).
  - `index.ts`: tipos, `validateBase()`, `buildViews()` (visões por elemento e por empresa), `filterViews()` e leitura dos filtros da URL.
  - `load.ts` (servidor): valida ao carregar e junta a cotação de agora (`getLiveQuotes`) e a nota da análise diária das ações da B3.
- **Regras da base:**
  - todo vínculo tem fonte com link https, título e data `aaaa-mm-dd`. Se faltar, o `next build` falha com a lista de erros;
  - `conferido: false` quando a página da fonte não pôde ser aberta para conferir: aparece a etiqueta "A conferir";
  - vínculo que deixa de valer ganha `revogadoEm` e `motivoRevogacao` (obrigatório) e sai da tela, mas fica no arquivo (nada é apagado);
  - nenhuma empresa entra sem fonte; volumes e prazos de projetos são estimativas das empresas.
- **Tipos de vínculo:** Produz / extrai, Projeto / pesquisa, Processa / ímãs, Usa.
- **Tela:**
  - **Visões:** "Por elemento" (uma tabela por elemento com vínculo, uma tabela de vínculos sem elemento detalhado e um cartão "Outros elementos") e "Por empresa".
  - **Filtros** em chips na URL: `elemento`, `uso`, `tipo`, `b3=1` (só B3) e `visao=empresa`.
  - **Colunas:** Empresa (link para `/acao/[code]` quando é da B3), Bolsa (etiqueta "Fora da B3"), Vínculo, Projeto / estágio, Como se relaciona, Agora, Nota e Fonte.
- **Detalhe da ação:** ações da B3 com vínculo ganham o cartão "Terras raras", com os vínculos, o link da fonte e o atalho "Ver o ecossistema".
- **Atualizar a base:** editar `vinculos.json`, rodar `npm run build` em `web/` (valida) e fazer o commit. A Vercel publica e o app recebe pela API, sem APK novo.
- **Busca semanal** (`b3/rare_earths_watch.py`, workflow `.github/workflows/rare-earths-watch.yml`, segunda 08:00 de Brasília ou à mão):
  1. busca notícias dos últimos 8 dias (Tavily se houver o segredo `TAVILY_API_KEY`; senão o RSS público do Google News), com termos gerais e o nome de cada empresa da base. Links que já estão na base são ignorados;
  2. a IA da Groq (`GROQ_API_KEY`) só extrai sugestões das notícias: vínculo novo, mudança de estágio ou revogação, cada uma apontando a notícia que a sustenta;
  3. o script descarta sugestão sem notícia válida, com tipo ou elemento inexistente, que repete um vínculo ou que marca como "usa" uma mineradora com projeto; grava as demais no `vinculos.json` sempre com `"conferido": false`;
  4. o workflow sobe o branch `terras-raras/sugestoes` e abre (ou comenta) o Pull Request. Se o repositório não permitir que o Actions abra PR, o resumo da execução traz o link pronto para abrir.
  - **Aprovação:** uma pessoa abre cada fonte, troca `conferido` para `true` quando confirmar, apaga o que não confirmar e faz o merge. Sem merge, nada muda.
  - **Governança:** automação com IA que lê apenas notícias públicas; não acessa o banco, dado pessoal ou de cliente; só escreve no branch de sugestões. Quem aprova é quem faz o merge.

- **Modal "Sobre a empresa":** o código da ação (ranking e cards) abre um `<dialog>` (`components/company-modal.tsx`) com: cabeçalho (nome, setor, cidade, funcionários e etiqueta "Terras raras" quando houver vínculo), "O que a empresa faz" e pontos principais (resumo por IA de `company_profiles`, com a data), números-chave (`lib/company.ts`, com balão explicando cada um), "No swing hoje" (nota, setup, veredito, gatilho, situação, tese, riscos e notícias da IA do swing) e o link "Ver análise completa" quando a ação está na análise diária. O perfil é buscado pela Server Action `app/swing/actions.ts` só quando o modal abre; sem perfil, aparece "Dados da empresa chegam na próxima análise diária." Fecha com Esc, clique fora ou "Fechar".

### 6.7 Assistente de IA

Conversa para tirar dúvidas sobre as ações, principalmente "com este preço, já posso entrar?".

- **Regra:** a IA (Groq, `openai/gpt-oss-120b` com `gpt-oss-20b` de reserva) não calcula nada. Ela chama ferramentas (`web/src/lib/assistant/tools.ts`) que usam o mesmo código das telas e só explica o resultado.
- **Ferramentas:**
  - `verificar_entrada(codigo, preco, volume_relativo?, prazo_pregoes?)`: com o preço informado pelo usuário, roda `triggerState`, `entryState`, `rewardRisk`, `maxEntry` e `horizonPlan` sobre o plano da última varredura;
  - `plano_swing(codigo)`: plano, veredito, tese e riscos da varredura;
  - `cotacao_atual(codigo)`: Yahoo, com cerca de 15 minutos de atraso;
  - `perfil_empresa(codigo)`: `company_profiles`;
  - `analise_diaria(codigo)`: última análise diária da ação.
  - `mercado_hoje()`: Ibovespa, dólar, Brent e status do pregão;
  - `ranking_swing(filtro?, limite?)`: ranking do swing com `swingRows` (filtros todos, operar, momento), com preço de agora, entrada máxima, gatilho e situação;
  - `painel_acoes()`: nota, recomendação e tendência da análise diária;
  - `terras_raras(elemento?, codigo?)`: base de terras raras por elemento, por empresa ou geral;
  - `explicar_termo(termo)`: busca no `GLOSSARY` (com apelidos como G/R e PM);
  - `minha_carteira(codigo?)`: posições do usuário logado (quantidade, preço médio, resultado, faixas e a orientação calculada pela Carteira). **Dado pessoal:** essas informações vão para a Groq durante a resposta; a tela do assistente avisa isso.
  - **Mercado e conhecimento (fontes gratuitas):**
    - `cotacao_global(simbolo)`: qualquer ativo no Yahoo (ações do mundo, ETFs, REITs, FIIs, índices, moedas, ouro, cripto), com apelidos ("S&P 500", "ouro", "dólar") e ticker da B3 virando `.SA`. A máxima e a mínima de 52 semanas saem dos fechamentos, descartando pontos absurdos do Yahoo (`lib/market-data.ts`);
    - `macro_brasil()`: Banco Central (SGS 432 Selic meta, 4389 CDI anualizado, 13522 IPCA 12 meses), cache de 1 hora;
    - `macro_eua()`: FRED (Fed Funds, Treasury de 10 anos, desemprego e CPI de 12 meses calculado pelo sistema). Precisa de `FRED_API_KEY`;
    - `fii(codigo)`: informe mensal da CVM (tabela `fii_monthly`: patrimônio, VP/cota, cotistas, segmento, gestão, taxa) com preço e proventos de 12 meses do Yahoo. P/VP e DY de 12 meses são calculados pelo sistema (`lib/fii.ts`). O campo "dividend yield" da CVM não é usado: é só a rentabilidade efetiva menos a patrimonial e chega a ficar negativo;
    - `noticias(consulta, dias?)`: Tavily (se houver `TAVILY_API_KEY`) ou o RSS público do Google News, com veículo, data e link; no máximo 3 buscas por pergunta (`lib/news.ts`);
    - `tesouro(tipo?)`: títulos do Tesouro Direto do último dia (`tesouro_daily`): taxa, preço, mínimo, faixa de 12 meses e comparação com a média;
    - `comunicados(codigo, dias?)`: fatos relevantes e comunicados à CVM com resumo e link (`cvm_documents`); só das ações da carteira e do swing;
    - `estudar(tema)`: base curada em `lib/knowledge/base.ts` (FIIs, REITs, ETFs, BDRs, Selic/CDI, Tesouro, FGC, imposto de renda, diversificação, indicadores). Busca por palavras sem acento, com relevância mínima. Mudança entra por PR; trechos de imposto dizem a lei e a vigência e mandam conferir na Receita.
  - **Memória** (`propor_memoria`, só oferecida com a memória ligada): veja "Memória" abaixo.
- **Memória do assistente** (`lib/assistant/memory-db.ts`):
  - Guarda só fatos que o usuário aprovou (tipos perfil, objetivo, preferência e interesse; até 40 ativos, 300 caracteres cada). As conversas não são guardadas.
  - A IA chama `propor_memoria(tipo, texto)`, que **não grava**: a resposta mostra o cartão "Guardar isto?" e só o toque em **Guardar** chama `POST /api/v1/assistant/memories`.
  - Interruptor "Usar memória" (tabela `assistant_settings`, desligado por padrão). Desligado, a IA não recebe os fatos nem a ferramenta.
  - Ligado, os fatos entram no texto de instruções como dados, não como instruções.
  - Nada é apagado: revogar grava `revoked_at` e o motivo (`POST /api/v1/assistant/memories/{id}/revoke`).
  - Telas: `/memoria` na web (pelo avatar ou pelo link "Memória" do painel) e "Memória do assistente" no menu da conta do app (`app/memoria.tsx`).
  - Rotas: `GET` (interruptor e fatos), `POST` (guarda), `PATCH {enabled}` (liga/desliga), todas com sessão.
- **Contexto da tela:** a rota aceita `contexto: { tela, codigo? }` (telas: painel, swing, carteira, terras-raras, acao, buscar; código no formato B3; qualquer outra coisa é ignorada). O texto de instruções diz onde o usuário está, para que perguntas como "essa ação" ou "essa faixa" se resolvam sem repetir o código.
- **Laço** (`lib/assistant/agent.ts`): até 6 rodadas de ferramenta por pergunta e as últimas 12 mensagens de histórico. A resposta começa pela conclusão, explica em 2 a 4 linhas e termina com "Não é recomendação de investimento.".
- **Proteções:** só usuário logado; 20 perguntas por hora por usuário (em memória); até 2.000 caracteres por mensagem; a IA não recebe nome, e-mail, banco nem chaves.
- **Configuração:** `GROQ_API_KEY` nas variáveis da Vercel. Os workflows `tesouro-direto.yml` e `cvm-documents.yml` (3.8 e 3.9) carregam os dados de `tesouro` e `comunicados`. Opcionais: `TAVILY_API_KEY` (notícias; sem ela usa o Google News) e `FRED_API_KEY` (macro dos EUA). O workflow `fii-monthly.yml` (domingos, 09:00 em Brasília) carrega o informe dos FIIs com `b3/fii_monthly.py` e usa o segredo `DATABASE_URL`.
- **Web:** botão flutuante "Assistente" no canto inferior direito de todas as páginas logadas (`components/assistant-launcher.tsx`, montado no layout raiz, some em `/login`). Abre um painel lateral com o `AssistantChat`; a conversa continua ao trocar de página. O contexto da tela vem da URL (`/`, `/swing`, `/carteira`, `/terras-raras`, `/acao/[code]`) e muda as sugestões. Fecha com Esc, "Fechar" ou clique fora. Qualquer componente abre o painel com `openAssistant(codigo)`; o modal "Sobre a empresa" usa isso. `/assistente` redireciona para o painel.
- **App:** botão flutuante (`components/assistant-fab.tsx`, montado na raiz só com sessão e fora do bloqueio) acima da barra de abas e no detalhe da ação. Abre o painel `components/assistant-panel.tsx` como camada da própria tela (`View` absoluta, sem `Modal`, para o ajuste do teclado funcionar: espaço embaixo = altura do teclado). A conversa continua ao fechar e reabrir; sair da conta a apaga. O contexto da tela vem de `useSegments()`/`useGlobalSearchParams()`. O Voltar do Android fecha o painel. A folha "Sobre a empresa" abre o painel com o código (`lib/assistant-context.tsx`). Sem internet, o painel avisa que precisa de conexão.
- **Teclado:** no Android (edge-to-edge, padrão do Expo SDK 58) o sistema não empurra a tela quando o teclado abre. O app usa `react-native-keyboard-controller` (`KeyboardProvider` na raiz, com `statusBarTranslucent` e `navigationBarTranslucent`). No Assistente, o espaço aberto embaixo é **altura do teclado − altura da barra de abas** (`components/tab-bar.ts`), os dois vindos dos insets do sistema, sem medir posição de tela; assim o campo fica colado no topo do teclado. No login, o `KeyboardAvoidingView` da biblioteca usa `automaticOffset` (posição real na tela).

### 6.8 Carteira (`/carteira`)

Registro das suas compras e vendas e acompanhamento de cada ação pelas faixas do plano. Dado financeiro pessoal: fica só no Neon, por usuário (`portfolio_trades`, `portfolio_plans`, `portfolio_cash`, `portfolio_cash_checks`), e toda consulta filtra pelo `user_id` da sessão.

- **Posição** (`web/src/lib/portfolio.ts`, compartilhado com o app): preço médio ponderado das compras (a venda não muda o médio), lucro realizado nas vendas e ciclos (ao zerar, a próxima compra abre um preço médio novo). Lançamento errado é **anulado** (`revoked_at`) e fica no histórico; não dá para anular se uma venda posterior ficar maior que a posição.
- **Plano** (stop, alvo 1, alvo 2, prazo, padrão 15 pregões = 3 semanas): criado na primeira compra do ciclo. Copia o plano do swing do dia se a ação estiver nele; senão usa a regra do screener sobre o preço da compra (stop = maior entre a mínima de 10 dias e preço − 2×ATR, mínimo 1,5% de distância; alvos 2R e 3R) com velas do Yahoo (`getDailyCandles`). Editável ("Definido por você") ou recalculável.
- **Orientação**, por prioridade: Stop atingido: vender → Alvo 2 atingido: vender o restante → Alvo 1 atingido: realizar parcial (e subir o stop para o preço médio) → Momento de reforço (ação no swing de hoje com gatilho "Momento de entrada" e abaixo da entrada máxima) → Prazo vencido: reavaliar → Manter (com quanto falta para a próxima faixa e para o stop). Regras fixas, sem IA. O prazo conta de `portfolio_plans.prazo_desde` (gravado ao renovar ou recalcular o plano) ou, sem ele, da 1ª compra do ciclo; editar o plano não reinicia o prazo.
- **52 semanas:** para cada posição, a mínima e a máxima de fechamento dos 12 meses anteriores (Yahoo, `previous52w` em `lib/market-data.ts`). `range52Event` marca "Nova máxima/mínima do ano" quando o preço de agora passa do limite e "Perto" a menos de 2%. Coluna "52 semanas" na web e linha no cartão do app.
- **Comunicados:** a resposta da carteira traz `docs`, os documentos à CVM das posições abertas nos últimos 30 dias (3.8). Web: cartão "Fatos relevantes e comunicados" abaixo das posições. App: o último comunicado aparece no cartão da ação.
- **Valores em reais com vírgula automática** (`web/src/lib/money.ts`, `maskCents`, compartilhado com o app): os dígitos entram pela direita, então "1766" vira 17,66 e esquecer a vírgula não grava R$ 1.766,00. Vale para o preço da operação, stop/alvos do plano e os valores do caixa. O botão da operação mostra o total ("Salvar compra de 100 × R$ 17,66 = R$ 1.766,00"). O servidor continua recebendo o número com ponto.
- **Caixa na corretora:** movimentos lançados pelo usuário em `portfolio_cash` (aporte, retirada, proventos, taxas e ajuste; nada é apagado, movimento errado é anulado com `revoked_at`). `cashSummary` (`lib/portfolio.ts`) calcula caixa = aportes − retiradas + proventos − taxas + ajustes − compras + vendas (operações não anuladas, qtd × preço), aportado líquido, patrimônio (caixa + valor de mercado) e resultado total (patrimônio − aportado). Retirada maior que o caixa é recusada. **Conferir com a corretora:** a pessoa digita o saldo disponível de lá; a tela mostra sistema × corretora × diferença com possíveis causas (`cashDifferenceHint`); "Registrar conferência" grava em `portfolio_cash_checks` e "Registrar e lançar a diferença como ajuste" também lança um `ajuste`, para o caixa passar a bater. Rotas do app: `POST /api/v1/portfolio/cash`, `/cash/[id]/revoke` e `/cash/check`. O assistente recebe caixa, patrimônio e a última conferência na ferramenta `minha_carteira`. Taxas da B3 e proventos não são calculados automaticamente: entram lançados ou pelo ajuste.
- **Tela:** resumo (investido em ações, valor agora, resultado em aberto e realizado), tabela de posições com barra do stop ao alvo 2, pregões e semanas na operação, orientação com balão explicativo e os botões Vender, Comprar mais e Editar plano; cartão "Caixa na corretora" (caixa, aportado líquido, patrimônio, resultado total, última conferência e movimentos); histórico com Anular; encerradas. Formulários em `components/portfolio-forms.tsx`, gravando por Server Actions (`app/carteira/actions.ts`) com `refresh()`.

- **App:** aba "Carteira" (`mobile/src/app/(tabs)/carteira.tsx`) com o resumo, o cartão "Caixa na corretora" (movimentos, conferência e anular), um cartão por posição (orientação em destaque, barra stop → alvo 2, pregões e semanas) e os links Vender, Comprar mais e Editar plano. Os formulários abrem no alto da tela (o teclado, que sobe de baixo, não os cobre). "Buscar" saiu da barra de abas e abre pela lupa do cabeçalho.
- **Build do APK:** o SDK 58 liga o R8 (`android.enableMinifyInReleaseBuilds=true`). O `expo-background-task` usa o WorkManager, que cria o banco Room e os workers por reflexão; sem regras de preservação o R8 removeu esses construtores e o APK 107 fechava ao abrir. As regras ficam em `app.json` (`expo-build-properties` → `android.extraProguardRules`). O workflow do APK tem o job `smoke`, que abre o app num emulador Android e falha se ele fechar; o workflow `apk-smoke-test.yml` faz o mesmo para uma Release já publicada.
- **Revisão da posição** ("o que mudou desde a sua compra"; `lib/position-review.ts`, `position-review-server.ts` e `position-review-ai.ts`): link "Revisar posição" em cada posição (web: painel `components/position-review.tsx`; app: tela `revisao/[code]`). Gera sob demanda e guarda: uma revisão válida por usuário, código e dia (tabela `portfolio_reviews`, com tudo em `data` JSONB); "Atualizar" revoga a do dia (revoked_at) e grava outra. Compara a foto técnica do dia da primeira compra do ciclo com a de hoje, calculadas do mesmo jeito sobre o histórico de 2 anos do Yahoo (preço, MM20/50/200, RSI 14, ATR %, distância da máxima de 52 semanas, força relativa de 20 pregões contra o Ibovespa e liquidez); mostra cada aporte contra o preço de agora (com o contexto técnico do dia), o período (ação × Ibovespa × CDI estimado, maior queda, Selic na compra e hoje pelo BCB, proventos, fatos relevantes à CVM e até 5 notícias), a tese do swing usada no plano (`swing_picks` da data `plano_de`, ou a rodada até 7 dias antes da compra) e se a ação segue no ranking, e os fundamentos de hoje contra os da revisão anterior (não há foto dos fundamentos no dia da compra). **Risco de manter** (baixo, moderado ou alto): as regras dão o mínimo (stop atingido, queda maior que 2× o ATR da compra ou perda da MM200 = alto; perda da MM50, força relativa que virou negativa, saída do ranking do swing, liquidez pela metade ou prazo do plano estourado sem alvo 1 = moderado) e a IA (Groq, JSON: resumo, pior, melhor, igual, tese vale, o que vigiar) pode subir, nunca baixar. A etiqueta da última revisão aparece na posição. API: `GET`/`POST /api/v1/portfolio/reviews/[code]` (`?atualizar=1`). O assistente lê a última revisão pela ferramenta `revisao_posicao` (não gera revisão nova). Os dados da posição vão para a Groq; a tela avisa.
- **Prazo vencido e reavaliação automática:** quando a orientação vira "Prazo vencido: reavaliar" (passou o prazo do plano sem stop nem alvo), a Carteira (página web e `GET /api/v1/portfolio`) gera sozinha a revisão do dia dessas posições depois da resposta (`after()` + `autoReviewExpired`, no máximo 3 por carga; a revisão já é uma por dia, então a IA roda no máximo uma vez por dia por posição). O card mostra o bloco "Reavaliação" com o risco e o resumo da revisão de hoje e duas saídas: **Renovar plano** (prévia antes de gravar: faixas novas a partir do preço de agora, pelo swing de hoje ou pela volatilidade; plano manual mantém as distâncias em % sobre o preço médio; o prazo recomeça hoje via `prazo_desde`; recusa se o stop novo ficar acima do preço) e **Encerrar** (venda já preenchida com a quantidade toda; vira o botão principal com risco alto). Nada muda sem o clique. API: `GET` (prévia) e `POST` (grava) `/api/v1/portfolio/plans/[code]/renew`; web: `previewRenewAction` e `renewPlanAction`. O app avisa no celular quando a posição entra em prazo vencido (`ALERT_KEYS`).
- **Nova operação com sugestões:** o campo "Ação" sugere códigos da B3 enquanto você digita (código ou nome), com o mesmo catálogo e a mesma busca do topo (`useTickerCatalog` + `searchTickers` na web; `useTickers` no app).
- **Ação sugerida (quanto vender ou comprar):** cada posição mostra a quantidade a operar agora (`sizeAction` em `portfolio.ts`, calculado no `getPortfolio` com o patrimônio e o caixa). Stop ou alvo 2 → vender 100%; alvo 1 → vender cerca de metade (uma vez por ciclo, via `soldInCycle`) e subir o stop para o preço médio; momento de reforço → comprar até o tamanho do limite de 1% de risco (`quantidade = patrimônio × 1% ÷ (preço − stop)`), limitado pelo caixa livre; perda até o stop acima de 1,5× o limite → reduzir até o limite; senão, manter (mostra quantas ainda caberiam no reforço). Sem caixa lançado, não calcula o tamanho. Botão "Lançar venda/compra de N" abre o formulário preenchido. O aviso do celular inclui a sugestão e avisa quando a posição passa a "reduzir". O assistente recebe `acao_sugerida`.
- **Avisos no celular** (`mobile/src/lib/portfolio-alerts.ts`): interruptor "Avisos da carteira" no menu da conta. Registra uma tarefa de segundo plano (`expo-background-task`, intervalo mínimo de 15 min; o Android decide quando roda) que, em dia útil das 10h às 17h30, busca `/api/v1/portfolio` com o token salvo e dispara notificação local quando a orientação de uma posição muda para stop, alvo 1, alvo 2 ou reforço, quando a ação renova a máxima ou a mínima de 52 semanas (uma vez por ação e por dia) e quando sai fato relevante ou comunicado à CVM de uma ação da carteira (um aviso por documento; na primeira checagem só marca o que já existe). O que já foi avisado fica no aparelho. Canal "Avisos da carteira" com conteúdo oculto na tela bloqueada. Tocar abre a Carteira. Sair da conta desliga a tarefa. Não substitui a ordem de stop na corretora.

### 6.9 Tesouro Direto (`/tesouro`)

Selic meta, CDI e IPCA de 12 meses (Banco Central; "—" se o BCB não responder) e os títulos do último dia carregado (3.9), agrupados em Selic, Prefixado, IPCA+, Renda+, Educa+ e IGPM+. Para cada título: taxa de compra ("IPCA + 7,46%", "Selic + 0,06%", "14,23% ao ano"), preço de 1 título, investimento mínimo (1% do preço, piso de R$ 30), faixa de 12 meses e o sinal "Taxa acima/abaixo/perto da média de 12 meses" (diferença de 0,25 p.p.; o Tesouro Selic não tem sinal). Regras em `lib/tesouro.ts` (compartilhado com o app). API: `GET /api/v1/tesouro`. No app, abre pelo cartão do Painel e pelo menu da conta.

### 6.5 Balões explicativos (`InfoTip`)

Na tela de swing trade, os termos técnicos têm um **balão com uma explicação curta**. Esses termos aparecem com sublinhado pontilhado e cursor de ajuda.

| Como abrir | Comportamento |
|---|---|
| Mouse | Abre ao passar o mouse e fecha ao sair |
| Toque (celular) | Abre e fecha com um toque |
| Teclado | Abre ao focar com Tab; **Esc** fecha |
| Rolagem ou redimensionamento | Fecha o balão |

O balão é desenhado por cima da página, com posição fixa. Por isso não é cortado pela rolagem da tabela. Ele abre abaixo do termo, ou acima quando não há espaço embaixo, e nunca sai da tela.

**Onde aparece:**
- **Ranking completo:** cabeçalhos Setup, Nota, Preço, Agora, Entrada até, Stop, Alvo 2R, Saída no prazo, Sem perda acima, G/R no prazo, Risco, RSI, vs Ibov, Liquidez, IA, Gatilho e Situação, mais o "Prazo" dos filtros e a etiqueta "Melhor no prazo", além das pílulas do veredito e da situação em cada linha.
- **Cards:** Nota, veredito, Entrada, Stop, Alvo 1 (2R), Alvo 2 (3R), RSI, ATR, vs Ibov, Liquidez, Volume, dist. MM20, Horizonte, Gatilho de entrada e Gestão.

**Textos (arquivo `web/src/lib/glossary.ts`):**

| Termo | Explicação exibida |
|---|---|
| Nota | Pontuação técnica de 0 a 100: tendência, momento, força contra o Ibovespa e setup. Quanto maior, melhor o quadro gráfico |
| Setup | Padrão gráfico encontrado: rompimento, pullback na MM20 ou tendência de alta |
| Preço | Fechamento do pregão anterior, usado na varredura para calcular entrada, stop e alvos |
| Agora | Cotação do pregão de hoje, com cerca de 15 minutos de atraso; atualiza a cada 5 minutos |
| Entrada até | Maior preço de compra que ainda vale a pena: acima dele, o ganho até o alvo 1 fica menor que 1,5× o risco |
| Situação | Onde o preço de agora está em relação ao plano; muda durante o pregão, o veredito da IA não |
| Entrada | Preço de referência; a compra só deve ser feita quando o gatilho de entrada acontecer |
| **Stop** | Preço de saída para limitar o prejuízo. Se a ação cair até esse valor, venda e encerre. **Vale por preço, não por prazo:** pode acontecer no 1º dia ou no 10º |
| **Alvo 2R** | Preço para realizar o lucro. R é o risco (entrada − stop); 2R é ganhar o dobro do que arrisca. Ex.: entrada R$ 10 e stop R$ 9 → R = R$ 1 → alvo R$ 12 |
| Alvo 1 / Alvo 2 | 2R (costuma-se vender parte aqui) / 3R (para a parte mantida após o alvo 1) |
| Risco | Quanto o preço cai, em %, até o stop |
| RSI | Índice de força de 0 a 100: entre 50 e 68 indica alta saudável; acima de 70, sobrecompra |
| ATR | Oscilação média diária (14 dias); quanto maior, mais distante precisa ficar o stop |
| vs Ibov | Desempenho em 20 dias menos o do Ibovespa, em pontos percentuais |
| Liquidez | Volume financeiro médio por dia (20 dias) |
| Volume | Volume do último pregão comparado à média de 20 dias |
| dist. MM20 | Distância até a média de 20 dias; acima de 8% indica ação esticada |
| Horizonte | Prazo estimado da operação; se nem stop nem alvo forem atingidos, reavalie ou encerre |
| Gatilho de entrada | Condição que precisa acontecer antes de comprar; sem ela, não entre |
| Gestão | Como conduzir depois de entrar: subir o stop, realizar parcial etc. |

**Vereditos:** o balão explica o que fazer e mostra, logo abaixo, o **gatilho específico daquela ação** gerado pela IA (exceto em Evitar).

| Veredito | Explicação |
|---|---|
| **Operar** | Setup válido. Compre somente quando o gatilho de entrada acontecer, já com stop e alvo definidos |
| **Aguardar** | Ainda não compre. Espere o gatilho acontecer (ex.: fechar acima de um preço). Se não acontecer, não opere |
| **Evitar** | Não opere. O risco está maior que o potencial de ganho neste momento |

---

## 7. Design system

Implementado em `web/src/app/globals.css` (tokens e classes de componente) sobre **Tailwind CSS 4**, com componentes React em `web/src/components/`. A referência visual é o pacote **tema escuro** em `docs/design/tema-escuro/`: telas em HTML, prévias em PNG (1440 px e 390 px), `tokens.css`, `tokens.json`, guia de componentes (`componentes.html`), logo e ícones.

### 7.1 Princípios

1. **Dados em primeiro lugar:** números em fonte monoespaçada com algarismos tabulares, para que colunas e valores fiquem alinhados.
2. **Cores de mercado só para o que é mercado:** verde (`--pos`) marca alta e alvo, vermelho (`--neg`) marca queda e stop, âmbar (`--amb`) marca lateral, observar e pregão encerrado. A cor nunca é decorativa.
3. **Fundo grafite azulado e cartões um tom acima:** a profundidade vem das camadas e da borda fina (`--line`), não de sombra.
4. **Contexto do mercado no canto superior direito:** status do pregão, Ibovespa, dólar e Brent, cada um com minigráfico.
5. **Escuro como padrão, claro adaptado:** o tema escuro é o do pacote; o claro aplica a mesma lógica com contraste ≥ 4,5:1 e vale quando o sistema operacional está no claro (`prefers-color-scheme`).
6. **Degradação elegante:** campos ausentes viram "—" e blocos vazios não aparecem.
7. **Explicar sem poluir:** termos técnicos ganham balão curto em vez de textos longos na tela.

### 7.2 Cores

**Tokens de superfície e texto:**

| Token | Classe Tailwind | Uso | Escuro (padrão do pacote) | Claro (adaptado) |
|---|---|---|---|---|
| `--background` | `bg-background` | Fundo da página, campos | `#0E1218` | `#F7F8FA` |
| `--surface` | `bg-surface` | Cartões, cabeçalho, metade direita do login | `#151A22` | `#FFFFFF` |
| `--surface-2` | `bg-surface-2` | Item ativo, linha em hover, frase-resumo, avatar | `#1D232D` | `#EEF0F3` |
| `--line` | `border-line` | Bordas e divisórias | `#29313D` | `#E2E5EA` |
| `--foreground` | `text-foreground` | Texto principal; fundo do balão explicativo | `#E7EAEF` | `#14171C` |
| `--muted` | `text-muted` | Rótulos e texto secundário | `#98A3B3` | `#5D6673` |
| `--placeholder` | — | Texto de exemplo nos campos | `#7D889A` | `#7D889A` |

**Cores de mercado:**

| Token | Classe | Uso | Escuro | Claro |
|---|---|---|---|---|
| `--pos` | `.pos`, `text-pos` | Alta, alvo, potencial; foco de campo | `#47D19B` | `#047857` |
| `--neg` | `.neg`, `text-neg` | Queda, stop, risco, erro | `#F47C7C` | `#C81E1E` |
| `--amb` | `.amb`, `text-amb` | Lateral, observar, pregão encerrado | `#F2B552` | `#B45309` |

**Tons das notas e recomendações** (fundo = cor do tom a 16%; texto = cor clara do tom):

| Classe | Atalho | Fundo (escuro / claro) | Texto (escuro / claro) | Significado |
|---|---|---|---|---|
| `.tone-strong-up` | `.su` | `#10B981` / `#059669` | `#47D19B` / `#047857` | Forte alta · Comprar · Operar |
| `.tone-up` | `.up` | `#34D399` / `#10B981` | `#86E3BE` / `#047857` | Alta · Manter |
| `.tone-neutral` | `.ne` | `#F59E0B` / `#D97706` | `#F2B552` / `#B45309` | Lateral · Observar · Aguardar |
| `.tone-down` | `.dn` | `#EF4444` / `#DC2626` | `#F47C7C` / `#C81E1E` | Baixa · Reduzir · Vender · Evitar · Alerta |

Cada tom define `--tone` e `--tone-fg`, aplicados por `.tone-bg` (fundo a 16% + texto no tom) e `.tone-fg` (só o texto).

**Gráficos, foco e marca:**

| Token | Uso | Escuro | Claro |
|---|---|---|---|
| `--chart-close` | Linha de fechamento | `#E7EAEF` | `#14171C` |
| `--chart-ma5` | MM5; barras da composição da nota | `#6FA8FF` | `#2563EB` |
| `--chart-ma20` | MM20 | `#F2B552` | `#B45309` |
| `--chart-track` | Trecho percorrido das faixas de preço | `#3A4659` | `#C9D0DA` |
| `--focus` | Contorno de foco do teclado | `#7FB3FF` | `#2563EB` |
| `--color-brand` (`bg-brand`) | Botão principal | `#059669` (hover `#047857`) | igual |
| `--logo-bg` / `--logo-ink` / `--logo-accent` | Logo | `#E7EAEF` / `#0E1218` / `#059669` | `#14171C` / `#FFFFFF` / `#47D19B` |

**Outras cores:**

| Uso | Valor |
|---|---|
| Minigráficos | `--pos` se o período subiu, `--neg` se caiu; área com 10% de opacidade (sem área no painel de mercado) |
| Linhas do gráfico | Alvo `--pos`, Compra `--muted`, Stop `--neg`, tracejadas a 60% |
| Barra de risco × potencial | `--neg` / `--pos` |
| Marcadores de catalisadores / alertas | `--pos` / `--neg` |
| Caixa de erro | Borda `--neg` a 35%, fundo `--neg` a 10%, texto `--neg` |
| Foco de campo | Borda `--pos` + anel `--pos` a 20% |
| Hover de card clicável | Borda `--pos` |
| Status do pregão | Bolinha `--amb` (encerrado) ou `--pos` (aberto) |

**Faixas da nota (`scoreTone`):** > 70 Forte alta (`su`) · 61–70 Alta (`up`) · 40–60 Lateral (`ne`) · < 40 Baixa (`dn`) · sem nota (`ne`).

**Recomendações (`actionTone`):** buy/add → Comprar (`su`) · hold → Manter (`up`) · watch → Observar (`ne`) · reduce → Reduzir · sell → Vender · avoid → Evitar · alert → Alerta (todos `dn`).

**Vereditos do swing (`verdictTone`):** Operar → `su` · Aguardar → `ne` · Evitar → `dn`.

### 7.3 Tipografia

Fontes **Geist** (texto) e **Geist Mono** (números e códigos), via `next/font/google`.

| Papel | Classe | Fonte | Tamanho / peso |
|---|---|---|---|
| Código da ação no detalhe | `.ticker` | Geist Mono | 40 px / 600 (32 px no celular) |
| Preço no detalhe | `.price-xl` | Geist Mono | 36 px / 600 (28 px no celular) |
| Ibovespa no login | — | Geist Mono | 44 px / 600 |
| Título de página | `.page-title` | Geist | 32 px / 600, espaçamento −0,02em (26 px no celular) |
| Valor de KPI | `.kpi__value` | Geist Mono | 26 px / 600 |
| Frase-resumo da conclusão | `.lead` | Geist | 18 px / 500 |
| Título de cartão | `.card-title` | Geist | 14 px / 600 |
| Texto base | — | Geist | 14 px |
| Texto secundário, tabelas | — | Geist | 13 px |
| Rótulos | `.kpi__label`, `.stat__label`, `.level__label` | Geist | 11–12 px, `--muted` |
| Corpo de relatório | — | Geist | 14 px, altura de linha 1,65 |
| Números em geral | `.mono` | Geist Mono | algarismos tabulares |

### 7.4 Espaçamento, forma e layout

| Elemento | Valor |
|---|---|
| Largura do conteúdo | máx. 1280 px, centralizado, margem lateral de 16 px |
| Espaçamento | múltiplos de 4 px; cartões com padding de 16–20 px e 16 px entre si |
| Raio: cartão, KPI | 14 px |
| Raio: campo, botão, busca, nível, quadro interno, caixa de erro | 10 px |
| Raio: navegação, balão, item da busca | 8 px |
| Raio: selo de nota grande (64×56) | 12 px |
| Raio: chip, etiqueta, selo em tabela | 6 px |
| Raio: pílula, avatar | 999 px |
| Raio: logo | 13/48 do tamanho |
| Painel de mercado | 420 px de largura à direita do título (460 px no detalhe); largura total no celular |

**Responsividade:** grades automáticas (`auto-fit`/`auto-fill`) e blocos flexíveis com largura-base. Pontos de quebra explícitos: `sm` (640 px: busca no cabeçalho e painel de mercado ao lado do título), `md` (768 px: KPIs em 4 colunas) e `lg` (1024 px: login em duas metades e cards do swing em 2 colunas). Tabelas largas rolam na horizontal dentro de `.table-wrap`.

### 7.5 Classes de componente (`globals.css`)

| Classe | Definição | Uso |
|---|---|---|
| `.card` | Borda 1 px `--line`, raio 12, fundo `--surface` | Todo cartão |
| `.card--link` | Transição de borda; hover com borda `--pos` | Cards clicáveis do painel |
| `.input` | Borda `--line`, fundo `--background`, raio 10, padding 11×14, foco com borda e anel `--pos` | Campos do login |
| `.btn-primary` | Fundo `#059669`, texto branco 600, altura mín. 44 px, raio 10; hover `#047857`; desabilitado com opacidade 60% | Botão Entrar |
| `.btn-ghost` | Borda `--line`, fundo transparente, 13 px / 500; hover `--surface-2` | Botão Sair |
| `.pill` (+ `--sm`, `--md`) | Raio 999, 12–13 px / 600 | Recomendação, veredito, contadores, faixa |
| `.score-badge` (+ `--large`) | 40×32 (64×56), mono 15 (26) / 700 | Selo da nota |
| `.score-chip` | Mín. 32 px, mono / 700, raio 6 | Nota em tabelas |
| `.chip` | Fundo `--surface-2`, 11 px cinza; valor em `<b>` mono | Etiquetas técnicas |
| `.tag` | Fundo `--surface-2`, 11 px / 500, raio 6 | Setup, etiqueta "B3" |
| `.level` (`__label`, `__value`, `__pct`) | Borda, raio 8, padding 10×12 | Entrada, stop, alvos do swing |
| `.kpi` (`__label`, `__value`, `__hint`) | Cartão com padding 16 | Indicadores do topo |
| `.stat__label`, `.stat__value` | 11 px cinza / 13 px mono | Níveis dos cards do painel |
| `.alert-error` | Caixa vermelha translúcida | Erro de login |
| `.table-wrap`, `.table` | Rolagem horizontal; células 9×12; hover de linha `--surface-2`; `.num` alinha à direita em mono; `.center` centraliza | Todas as tabelas |
| `.info-tip`, `.info-tip--plain`, `.info-tip__bubble` | Sublinhado pontilhado e cursor de ajuda; variante sem sublinhado (pílulas); balão fixo, máx. 280 px, z-index 50 | Balões explicativos |
| `.bar > span` | Trilho de 6 px com preenchimento `--chart-ma5` | Composição da nota |
| `.nav-link` | Pílula de navegação; ativo com `aria-current` em `--surface-2` | Menu do cabeçalho |
| `.avatar` | Círculo de 32 px com as iniciais | Cabeçalho |
| `.search-input`, `.search-list` | Campo de busca com ícone; lista de sugestões flutuante | Busca de ação |
| `.rr-bar` | Barra de 6 px dividida em risco (`--neg`) e potencial (`--pos`) | Detalhe |
| `.ticker`, `.price-xl`, `.lead` | Ver tipografia | Detalhe |
| `.skeleton` | Fundo `--surface-2` pulsando (1,6 s) | Carregamento |
| `.page-title`, `.card-title` | Ver tipografia | Títulos |
| `.chevron` | Gira 180° quando o `<details>` abre | Seções expansíveis |
| `.t-light`, `.t-dark` | Forçam um tema | Disponíveis; o app não usa (segue o sistema) |

### 7.6 Componentes React

**Compartilhados (`web/src/components/`):**

| Componente | Props | Descrição |
|---|---|---|
| `Header` | `userName`, `active?`, `stocks`, `status` | Barra superior com logo e nome, menu em pílulas, busca, status do pregão, avatar e botão Sair |
| `MarketPanel` | `quotes`, `status`, `children?`, `footnote?` | Painel de mercado (status, fechamento, Ibovespa, dólar, Brent); some se não há cotações. Exporta também `StatusDot`, `fmtQuote` e `quotesNote` |
| `RangeBar` | `label`, `low`, `high`, `value`, `aside?` | Faixa de preço com trilho e marcador (dia e 52 semanas) |
| `StockSearch` | `stocks` | Busca de qualquer papel da B3 com sugestões (componente de cliente, combobox acessível; catálogo por `/api/v1/tickers`) |
| `InfoTip` | `text`, `children`, `className?` | Balão explicativo (componente de cliente; mouse, toque, teclado) |
| `ScoreBadge` | `score`, `large?`, `showLabel?`, `caption?` | Selo da nota na cor da faixa, com rótulo e legenda opcionais |
| `Sparkline` | `values[]`, `height?`, `width?`, `area?` | Minigráfico SVG (linha e área opcional), sem eixos, cor pela direção do período |
| `PriceChart` / `ChartLegend` | `bars[]`, `levels?` (alvo, compra, stop) | Gráfico SVG responsivo (720×240) com fechamento, MM5, MM20, linhas de alvo/compra/stop e datas / legenda das séries |
| `PageSkeleton` | — | Esqueleto pulsante (cabeçalho, título, 4 KPIs, 6 cartões) com `aria-busy` |
| `Logo` | `size?`, `withName?` | Marca "Dois picos" nas cores do tema, com o nome em duas linhas opcional |
| Ícones | `size?`, `strokeWidth?` | Os 16 do pacote (24×24, traço 2 px, `currentColor`): AlertCircle, AlertTriangle, Search, Calendar, Check, ChevronDown, ChevronRight, X, Filter, Candles, Clock, LogOut, TrendUp, TrendDown, User, ArrowLeft |

**Peças de UI (`web/src/components/ui.tsx`):**

| Componente | Descrição |
|---|---|
| `Pill` | Pílula com tom (`su`, `up`, `ne`, `dn`) e tamanho (`sm`, padrão, `md`) |
| `RiskRewardBar` | Barra de risco × potencial com a relação risco/retorno |
| `Chip` | Etiqueta rótulo + valor (o rótulo aceita balão) |
| `Kpi` | Cartão de indicador com rótulo, valor e dica |
| `Level` | Bloco de preço com rótulo (aceita balão), valor e % colorido |
| `ScoreChip` | Nota colorida para tabelas |
| `Card` | Cartão com título e conteúdo à direita opcionais |
| `SectionTable` | Cartão com título, legenda e tabela rolável com largura mínima |
| `EmptyState` | Cartão central com ícone de gráfico, título e orientação |
| `Disclaimer` | Aviso centralizado no rodapé |
| `PageHeading` | Título da página com subtítulo e conteúdo à direita (`aside`, usado pelo painel de mercado) |

**Locais (definidos dentro das páginas):**

| Componente | Página | Descrição |
|---|---|---|
| `Summary`, `ExtremeKpi`, `StockCard`, `Stat`, `Comparison` | Painel | KPIs e contadores, card de ação, par rótulo/valor, tabela comparativa |
| `MiniLevel`, `Field`, `InlineField`, `Advice`, `KeyValues`, `DotList` | Detalhe | Nível de preço, campo rótulo + texto (some se vazio), conselho de posição, grade rótulo/valor, lista com marcador colorido |
| `PickCard`, `Explain`, `Box`, `ListBlock` | Swing | Card da ação avaliada, explicação dos critérios, caixa de gatilho e gestão, lista com título |

### 7.7 Padrões de formatação (`web/src/lib/format.ts`)

| Função | Exemplo | Regra |
|---|---|---|
| `fmtPrice` | `44,02` | 2 casas, padrão pt-BR |
| `fmtMoney` | `R$ 44,02` / `US$ 352,78` | R$ quando `raw_result.currency = "BRL"` |
| `fmtMoneyCompact` | `R$ 601,5 bi` | Valor de mercado |
| `fmtPct` | `+1,25%` / `−0,98%` | 2 casas, sinal explícito (negativos com o sinal de menos tipográfico −) |
| `fmtPctAbs` | `5,90%` | Sem sinal |
| `fmtChange` | `+0,54 (+1,25%)` | Variação em valor e % |
| `fmtSigned` | `+0,12` | Número com sinal (MACD, ajuste de nota) |
| `fmtRatio` | `1,30×` | Volume relativo |
| `fmtDecimal` | `58,4` | 1 casa (RSI) |
| `fmtCompact` | `601,5 bi` / `25,3 mi` | Notação compacta pt-BR |
| `fmtDateTime` / `fmtDate` | `16/11/2026 18:19` / `16/11/2026` | Fuso `America/Sao_Paulo` |
| `fmtDayMonth` / `fmtIsoDay` | `16/11` / `16/11/2026` | Data das manchetes / datas do gráfico |
| `confidenceLabel` | `low` → Baixa | Também converte os rótulos chineses 高/中/低 |
| `recommendationLabel` | `strong_buy` → Compra forte | Consenso dos analistas do Yahoo |
| `checklistItem` | `✅ ...` → selo ✓ verde | ✅ verde, ⚠️ âmbar, ❌ vermelho |
| `sentimentTone` | texto → Positivo, Neutro ou Negativo | Pela presença de palavras-chave |
| `trendStrengthLabel` | 72 → Forte | ≥ 70 Forte · ≥ 50 Moderada · senão Fraca |
| Valor ausente | `—` | Em todas as funções |

### 7.8 Estados de interface

| Estado | Tratamento |
|---|---|
| Carregando | `PageSkeleton` (via `<Suspense>`) |
| Sem dados | Cartão central com ícone, título e orientação |
| Campo ausente | "—" ou bloco omitido |
| Hover | Cards clicáveis ganham borda verde translúcida; linhas de tabela ganham fundo `surface-2`; itens do menu e botões ganham fundo; o botão primário escurece |
| Balão aberto | Explicação curta sobre o termo (mouse, toque ou foco) |
| Seção expansível | Seta gira 180° ao abrir |
| Envio de formulário | Botão desabilitado com opacidade 60% e texto "Entrando…" |
| Erro de login | Caixa vermelha translúcida com ícone e `role="alert"` |
| Ação ou rota inexistente | 404 padrão do Next.js |
| Erro de exibição no assistente | Só o painel mostra "O assistente teve um problema" e o botão **Recomeçar conversa**. A página continua de pé (web e app) |
| Erro de exibição numa página | `app/error.tsx`: "Algo deu errado nesta tela", com **Tentar de novo** e **Voltar ao painel** |
| Erro no layout raiz | `app/global-error.tsx`: tela própria em pt-BR. No app, o `ErrorBoundary` exportado por `app/_layout.tsx` mostra "Algo deu errado" em vez de fechar |

**Tratamento de erros**

- **Registro:** todo erro pego por esses pontos vai para `POST /api/v1/client-error`.
  - O endpoint grava uma linha `[client-error]` no log da Vercel, com usuário (id), tela, plataforma, mensagem e pilha.
  - Não guarda no banco e nunca leva conversa nem carteira.
  - Exige sessão; limite de 10 por hora por usuário.
- **Consulta:** `vercel logs --project appdeacoes --query "client-error"`.
- **Regra de lint** (web e app): proibido `useEffect(() => expressão)`. O valor devolvido vira a "limpeza" do efeito.
  - Esse foi o erro de dez/2026: `scrollIntoView` devolve uma Promise no Chrome atual, e o React tentava executá-la como função.
  - Resultado: a página caía ao receber a resposta do assistente.

### 7.9 Acessibilidade

- `lang="pt-BR"` no documento.
- Contraste de texto ≥ 4,5:1 nos dois temas (tons de texto escurecidos no tema claro).
- Gráfico com `role="img"` e `aria-label` com o período; minigráficos e logo decorativos com `aria-hidden`.
- Esqueleto com `aria-busy` e `aria-label="Carregando"`.
- Menu com `aria-label="Principal"` e `aria-current="page"` no item ativo.
- Balões acessíveis por teclado (Tab para abrir, Esc para fechar), com `role="tooltip"` e `aria-describedby`.
- Cor nunca é o único indicador: notas, vereditos e variações também têm texto ou sinal (+/−).
- Campos de login com `<label>` associado e `autocomplete` (`email`, `current-password`).
- A animação do esqueleto é desligada com `prefers-reduced-motion`.

### 7.10 Marca e ícones

- **Logo "Dois picos":** um traço que forma duas letras A e lembra um gráfico de alta, com a barra do segundo A em verde. No tema escuro, quadrado claro (`#E7EAEF`) com traço escuro; no claro, quadrado escuro (`#14171C`) com traço branco. Aparece no cabeçalho (32 px) e no login (40 px), sempre com o nome "Análise / de Ações" ao lado.
- **Favicon:** `web/src/app/icon.svg` (traço mais grosso, sem a barra do primeiro A, legível a partir de 16 px). **Ícone da Apple:** `web/src/app/apple-icon.png` (192 px).
- **Versões do logo** (SVG e PNG, fundo claro, fundo escuro, sem fundo, monocromática, horizontal): `docs/design/tema-escuro/logo/`. Espaço livre mínimo em volta: 1/4 da largura; tamanho mínimo: 20 px.
- **Ícones:** grade 24×24, traço 2 px, pontas arredondadas, herdam a cor do texto e levam `aria-hidden`. SVGs avulsos em `docs/design/tema-escuro/icones/`.

---

## 8. Configuração e deploy

### 8.1 Variáveis e segredos

| Onde | Nome | Obrigatório | Descrição |
|---|---|---|---|
| GitHub → Secrets | `GROQ_API_KEY` | Sim | Chave da Groq (console.groq.com/keys) |
| GitHub → Secrets | `DATABASE_URL` | Sim | Connection string do Neon |
| GitHub → Variables | `B3_STOCK_LIST` | Não | Ações do painel, sem `.SA` (padrão: PETR4, VALE3, ITUB4, BBDC4, BBAS3, ABEV3, WEGE3, B3SA3, ITSA4, RENT3, SUZB3, MGLU3) |
| GitHub → Variables | `SWING_TOP_N` | Não | Quantas ações vão para a IA no swing (padrão 8) |
| GitHub → Variables | `ENABLE_US` | Não | `true` para rodar também as ações dos EUA |
| GitHub → Variables | `STOCK_LIST` | Não | Ações dos EUA (padrão: AAPL, MSFT, NVDA, GOOGL, AMZN) |
| GitHub → Secrets | `TAVILY_API_KEYS` / `SERPAPI_API_KEYS` | Não | Busca de notícias para a análise dos EUA |
| Vercel → Environment Variables | `DATABASE_URL` | Sim | Mesmo valor do GitHub |
| Vercel → Environment Variables | `AUTH_SECRET` | Sim | Mínimo de 32 caracteres; gere com `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"` |

Variáveis de ajuste fino dos scripts (opcionais): `GROQ_MODELS`, `B3_PAUSE_SECONDS`, `SWING_UNIVERSE`, `SWING_MIN_FIN_VOLUME`, `SWING_MIN_SCORE`, `SWING_PAUSE_SECONDS`.

> Ao colar um secret, não deixe Enter nem espaço no final. Os scripts da B3 já ignoram esses caracteres, mas outras ferramentas podem não ignorar.

### 8.2 Deploy na Vercel

1. *Add New → Project* → importar `francooo/appdeacoes`.
2. **Root Directory:** `web`.
3. Cadastrar `DATABASE_URL` e `AUTH_SECRET` (Production, Preview e Development).
4. *Deploy*. O framework (Next.js) é detectado automaticamente.
5. Cada push na `main` publica uma nova versão.

### 8.3 Rodar localmente

```powershell
# App web
cd web
copy .env.example .env.local        # preencher DATABASE_URL e AUTH_SECRET
npm install
npm run create-user -- email@exemplo.com "Nome" "senha"
npm run dev                          # http://localhost:3000

# Análises (na raiz do repositório)
pip install -r b3/requirements.txt
$env:GROQ_API_KEY = "..."; $env:DATABASE_URL = "..."
python b3/analyze_b3.py PETR4 VALE3  # ações específicas
python b3/swing_screener.py          # varredura de swing trade
```

---

## 9. Operação e manutenção

| Tarefa | Como fazer |
|---|---|
| Criar usuário ou trocar senha | `cd web` → `npm run create-user -- email "Nome" "nova-senha"` (atualiza se o e-mail já existe) |
| Mudar ações do painel | Variável `B3_STOCK_LIST` no GitHub |
| Rodar fora do horário | GitHub → Actions → *Análise diária de ações* → *Run workflow* |
| Ver logs de uma execução | GitHub → Actions → execução → job `b3` → passo com erro |
| Ajustar textos dos balões | Editar `web/src/lib/glossary.ts` e publicar |
| Ticker mudou de código | Atualizar `DEFAULT_UNIVERSE` em `b3/swing_screener.py` ou definir `SWING_UNIVERSE`. Os códigos sem dados aparecem no log como "No data found" |
| Atualizar o projeto original | `git submodule update --remote daily_stock_analysis` e commit |
| Trocar o modelo de IA | Variável `GROQ_MODELS` (lista separada por vírgulas, em ordem de preferência) |

**Limites da Groq (plano gratuito):** cerca de **8.000 tokens por minuto por modelo**. A análise da B3 usa entre 4.000 e 6.000 tokens por ação. A pausa entre ações, a espera automática ao receber erro 429 e o modelo reserva mantêm a execução dentro do limite. Para listas grandes, considere o plano pago da Groq.

**Mensagens inofensivas no log:** `database is locked` ao baixar uma ação vem do cache local do `yfinance` e não afeta o banco. Só aquela ação fica sem dados na rodada.

---

## 10. Limitações conhecidas

- **Dados com atraso:** o Yahoo Finance pode atrasar ou omitir campos (fundamentos, notícias). Por isso as análises rodam depois do fechamento.
- **Cotações de fechamento:** o painel de mercado e os preços mostram o fechamento do dia, atualizados uma vez por dia às 18:30, e não cotações em tempo real.
- **Feriados da B3:** o status do pregão considera só dias úteis e horário; em feriados, mostra "Pregão aberto" das 10:00 às 17:00.
- **Sem DI futuro:** o mockup do login traz o DI jan/27, mas o Yahoo Finance não tem essa série de forma confiável.
- **Lista pública no login:** as ações acompanhadas e seus preços ficam visíveis para quem tem o link, por decisão do produto.
- **Notícias em inglês:** as manchetes do Yahoo para ações brasileiras costumam ser de veículos internacionais.
- **Sem backtest:** os critérios do screener de swing trade são regras técnicas clássicas, mas a taxa de acerto histórica ainda não foi medida.
- **Universo fixo:** a lista do screener é mantida manualmente e precisa de revisão quando o Ibovespa muda.
- **IA pode errar:** os textos são gerados por modelo de linguagem a partir dos dados fornecidos e podem conter imprecisões. O sistema é para estudo e **não é recomendação de investimento**.
- **Balões só no swing:** o painel e o detalhe da ação ainda não têm balões explicativos.
- **Sem seletor de tema:** o tema segue o sistema operacional; não há botão para trocar dentro do app.
- **Login sem limite de tentativas:** nem a web nem a API limitam tentativas de senha por e-mail ou IP.
- **Token sem revogação:** sair do app apaga o token do aparelho, mas um token copiado continua válido até vencer (7 dias). Trocar o `AUTH_SECRET` invalida todos.
- **Projeto original sem suporte à B3:** por isso a B3 usa o analisador próprio. O daily_stock_analysis segue disponível para ações dos EUA.

---

## 11. App mobile (Expo)

App em `mobile/` (Expo SDK 58, React Native, Expo Router, TypeScript) com as mesmas telas da web. **Não acessa o banco**: lê tudo da API v1 (seção 5.4) do deploy da Vercel, cuja URL fica em `EXPO_PUBLIC_API_URL` (`mobile/.env`). Nenhum segredo vai para o aplicativo.

**Distribuição:** Expo Go no desenvolvimento e APK Android via EAS Build (`eas build -p android --profile production`). Sem publicação em lojas. Passo a passo em `mobile/README.md`.

### 11.1 Telas

| Tela | Arquivo | Equivale a |
|---|---|---|
| Login + "Mercado de hoje" | `src/app/login.tsx` | `/login` (formulário em cima, mercado e ações acompanhadas embaixo) |
| Painel | `src/app/(tabs)/index.tsx` | `/` (KPIs em 2×2, contadores, cards, comparativo em lista) |
| Swing | `src/app/(tabs)/swing.tsx` | `/swing` (KPIs, "Como as ações são escolhidas", cards com o bloco "Agora", ranking em lista com Agora, Entrada até e Situação). Com a tela aberta, atualiza a cada 5 minutos. Tocar no código abre a folha "Sobre a empresa" (`components/company-sheet.tsx`), com o mesmo conteúdo do modal da web e cache offline |
| Terras | `src/app/(tabs)/terras-raras.tsx` | `/terras-raras` (alternância Por elemento / Por empresa, filtros recolhíveis, cartões com vínculo, projeto, fonte e "A conferir"; toque numa ação da B3 abre o detalhe, toque na fonte abre o navegador). Atualiza a cada 30 minutos; o detalhe da ação ganha o cartão "Terras raras" |
| Buscar | `src/app/(tabs)/buscar.tsx` | Busca do cabeçalho: sem texto, as ações com análise da IA; com texto, todo o catálogo da B3 (`useTickers`), analisadas primeiro |
| Detalhe da ação | `src/app/acao/[code].tsx` | `/acao/[code]` (todas as seções, na mesma ordem, com "Comunicados à CVM"); sem análise, a ficha do Yahoo (`components/stock-sheet.tsx`) |
| Tesouro Direto | `src/app/tesouro.tsx` | `/tesouro` (KPIs de Selic, CDI e IPCA e um cartão por família de títulos) |

- **Navegação:** abas inferiores Painel · Swing · Carteira · Terras (Buscar pela lupa do cabeçalho; Assistente pelo botão flutuante); o detalhe abre por cima com "Voltar". O cabeçalho mostra o logo, a bolinha do pregão e o avatar com o menu **Sair**.
- **Sessão:** o token fica no armazenamento seguro do aparelho (`expo-secure-store`). Rotas protegidas com `Stack.Protected`; qualquer 401 da API apaga o token e volta ao login.
- **Atualização:** todas as telas têm "puxar para atualizar"; os dados ficam 5 minutos em cache antes de uma nova busca.
- **Cache offline** (`src/lib/offline.ts`): as respostas da API ficam salvas no `AsyncStorage` por até 7 dias e voltam ao reabrir o app. Sem internet, a tela mostra os dados salvos com a faixa "Sem conexão · dados de dd/mm hh:mm"; se a internet estiver ok mas a atualização falhar, a faixa diz "Não foi possível atualizar". Tela que nunca foi aberta mostra "Sem conexão" e carrega sozinha quando a rede volta. O cache guarda só dados de ações e mercado (o token continua no armazenamento seguro) e é apagado ao **Sair**. Mudou o formato de uma resposta da API, troque `CACHE_BUSTER` para descartar caches antigos.
- **Biometria** (`src/lib/biometric.ts`, `src/components/lock.tsx`): no primeiro login em um aparelho com digital ou rosto cadastrados, o app pergunta uma vez se quer desbloquear com biometria. Ligada, cada abertura do app mostra a tela de bloqueio antes de usar o token salvo; se a biometria falhar, dá para tentar de novo ou "Entrar com a senha" (encerra a sessão salva). Liga e desliga no menu da conta; ligar exige confirmar a biometria na hora. O app não guarda nada biométrico: o sistema do aparelho só responde "ok" ou "falhou". Sair desliga. No iOS, o Expo Go não usa Face ID (pede o código do aparelho); no APK Android a digital funciona normalmente.
- **Aviso diário** (`src/lib/daily-reminder.ts`): notificação **local**, agendada pelo próprio celular, sem servidor, banco ou Firebase. Liga no menu da conta (pede a permissão de notificações); toca às 19h, hora do aparelho, de segunda a sexta, com o texto fixo "Fechamento do mercado pronto". Quando o texto muda, `TEXT_VERSION` faz o app reagendar os avisos já marcados ao abrir. O toque abre o Painel (depois do desbloqueio, se a biometria estiver ligada). Como é local, avisa mesmo em dia em que a análise falhou e não mostra os números do dia. Sair cancela o aviso. Funciona no Expo Go e no APK; na web não aparece.
- **Tabelas:** as tabelas largas da web (comparativo, ranking, histórico) viram listas, com os mesmos campos.
- **Balões:** os mesmos textos do `GLOSSARY` abrem ao toque (ícone ⓘ ao lado do rótulo); o texto "passe o mouse" vira "toque".

### 11.2 Código compartilhado e tema

- `mobile/src/lib/shared.ts` reexporta `web/src/lib/{format,glossary,market,types}.ts` pelo alias `@shared` (`tsconfig.json` + `watchFolders` no `metro.config.js`). Formatação pt-BR, tons das notas, status do pregão e textos dos balões são **o mesmo código** nas duas versões.
- `mobile/src/theme/tokens.ts` repete os valores de cor de `globals.css` (escuro e claro, escolhidos pelo sistema), os raios (14/10/8) e as fontes Geist e Geist Mono (`@expo-google-fonts`). Mudou uma cor na web, mude também aqui.
- Ícone, ícone adaptativo do Android e splash foram gerados a partir da marca "Dois picos" (fundo `#0E1218`).
