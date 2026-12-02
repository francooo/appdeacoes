# Análise de Ações: pacote do tema escuro

Telas, elementos, ícones e design system do modelo "A · Tela 3 escura refinada".

## Conteúdo
- `telas/`: as quatro telas em HTML estático. São elas `login.html`, `painel-do-dia.html`, `detalhe-da-acao.html` e `swing-trade.html`. Abra qualquer uma no navegador; os links entre as telas funcionam.
- `telas/fonte-editavel/`: os arquivos `.dc.html` originais do canvas, para editar no Claude Design.
- `previas/`: imagens de cada tela inteira em PNG, a 1440 px de largura, e o Login e o Painel também na largura de celular (390 px).
- `design-system/`: o arquivo `tokens.css` (variáveis CSS), o `tokens.json` (os mesmos tokens em JSON), o `DESIGN-SYSTEM.md` (guia de uso) e o `componentes.html` (página com cores, tipografia, controles, etiquetas, painel de mercado, tabela, ícones e logo).
- `logo/`: o logo "Dois picos" em SVG (marca, horizontal e favicon) e em PNG.
- `icones/`: 16 ícones em SVG, com traço de 2 px e `currentColor`.

## Observações
- As fontes Geist e Geist Mono são carregadas do Google Fonts. Sem internet, o navegador usa a fonte do sistema.
- Todas as cotações, notas e textos das telas são dados de exemplo.
