# Design system: Análise de Ações (tema escuro)

Este é o padrão visual da tela "A · Tela 3 escura refinada", aplicado ao Login, ao Painel do dia, ao Detalhe da ação e ao Swing Trade. Os valores exatos estão em `tokens.css` e `tokens.json`. Para ver todos os elementos juntos, abra `componentes.html`.

## Princípios
- **Fundo grafite azulado e cartões um tom acima.** A profundidade vem das camadas e da borda fina (`--line`), não de sombra.
- **Cores de mercado só para o que é mercado.** O verde (`--pos`) marca alta e alvo, o vermelho (`--neg`) marca queda e stop, e o âmbar (`--amb`) marca lateral, observar e pregão encerrado.
- **Números sempre em Geist Mono com algarismos tabulares**, para que os valores fiquem alinhados nas colunas. O texto usa Geist.
- **O canto superior direito traz o contexto do mercado:** o status do pregão, o Ibovespa, o dólar e o Brent, cada um com um minigráfico.

## Cores
| Token | Valor | Uso |
|---|---|---|
| `--bg` | #0E1218 | Fundo da página |
| `--surface` | #151A22 | Cartões, cabeçalho, painel lateral do login |
| `--surface2` | #1D232D | Item ativo, linha em hover, destaque da conclusão |
| `--line` | #29313D | Bordas e divisórias |
| `--fg` | #E7EAEF | Texto principal |
| `--muted` | #98A3B3 | Rótulos e texto secundário |
| `--brand` | #059669 | Botão principal e traço verde da marca |
| `--pos` | #47D19B | Alta, alvo, potencial |
| `--neg` | #F47C7C | Queda, stop, risco, erro |
| `--amb` | #F2B552 | Lateral, observar, pregão encerrado |

Etiquetas de nota e de recomendação: o fundo é o tom a 16% e o texto usa o tom claro (classes `.su`, `.up`, `.ne`, `.dn` com `.tone-bg`).
- Nota acima de 70: `su`, forte alta. Recomendação: Comprar.
- Nota acima de 60: `up`, alta. Recomendação: Manter.
- Nota de 40 a 60: `ne`, lateral. Recomendação: Observar.
- Nota abaixo de 40: `dn`, baixa. Recomendação: Reduzir ou Vender.

Todo texto passa de 4,5:1 de contraste sobre `--surface2`, que é a superfície mais clara.

## Tipografia
- **Fontes:** Geist (400, 500, 600, 700) e Geist Mono (400 a 700), do Google Fonts.
- **Escala:**
  - 40 px: código da ação, em Mono 600.
  - 36 px: preço.
  - 32 px: título de página.
  - 18 px: destaque.
  - 14 px: texto base e títulos de cartão.
  - 13 px: texto secundário.
  - 12 px: rótulos.
- **Texto corrido:** altura de linha de 1,55 a 1,65, com no máximo cerca de 72 caracteres por linha.

## Forma e espaço
- **Raios:**
  - 14 px: cartões.
  - 10 px: campos, botões e quadros internos.
  - 8 px: navegação.
  - 999 px: etiquetas em pílula.
- **Espaçamento:** múltiplos de 4 px. Os cartões usam 20 a 22 px de padding e 16 px de espaço entre si.
- **Largura máxima do conteúdo:** 1280 px.

## Componentes
- **Cabeçalho:**
  - à esquerda, o logo "Dois picos" e o nome em duas linhas;
  - a navegação em pílulas (o item ativo usa `--surface2`);
  - a busca;
  - à direita, o status do pregão, o avatar e o botão Sair.
- **Painel de mercado:** o status, as faixas de preço (trilho de 6 px com marcador de 3 × 14 px) e três indicadores com minigráfico.
- **Nota:** um quadrado de 64 × 56 px com o número em Mono 700, ao lado da faixa e da recomendação em pílula.
- **Níveis:** compra, stop e alvo, com a barra de risco × potencial.
- **Tabelas:** cabeçalho em `--muted` de 12 px, linhas com borda superior e destaque `--surface2` no hover.
- **Login:** dividido em duas metades. À esquerda ficam o formulário e a mensagem de erro, em `role="alert"`. À direita fica o painel "Mercado de hoje", com o Ibovespa, os indicadores e as ações acompanhadas.

## Ícones
Os ícones estão na pasta `../icones/`. Usam grade de 24 px, traço de 2 px, pontas arredondadas e `currentColor`. Os ícones que servem de decoração levam `aria-hidden="true"`.

## Logo
O logo é o "Dois picos": um traço que forma duas letras A e lembra um gráfico de alta, com a barra do segundo A em verde. As versões estão na pasta `../logo/`:
- quadrado claro, para fundo escuro;
- quadrado escuro, para fundo claro;
- sem fundo;
- monocromática;
- favicon;
- logo horizontal;
- PNG em 512, 192 e 32 px.

O espaço livre mínimo em volta da marca é 1/4 da largura dela. O tamanho mínimo é 20 px; nesse tamanho, use o `favicon.svg`.
