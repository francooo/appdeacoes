# Análise de Ações · app mobile (Expo)

Versão para celular do painel web (`../web`). Tem as mesmas telas: login com "Mercado de hoje", Painel do dia, Swing Trade, Terras Raras, busca e detalhe da ação. Usa tema escuro ou claro conforme o sistema.

O app **não acessa o banco**. Os dados vêm da API do próprio deploy da Vercel (`/api/v1/*`), autenticada com o mesmo login da web. Nenhuma chave ou senha fica no aplicativo.

## Rodar no celular (Expo Go)

1. Instale o **Expo Go** no celular (Play Store ou App Store).
2. Crie o arquivo `mobile/.env` a partir do `.env.example`, com a URL do deploy da Vercel:
   ```
   EXPO_PUBLIC_API_URL=https://appdeacoes.vercel.app
   ```
   Para testar contra a web local (`npm run dev` em `../web`), use o IP da máquina na rede, por exemplo `http://192.168.0.10:3000`. O celular precisa estar no mesmo Wi-Fi.
3. Instale e inicie:
   ```
   npm install
   npx expo start
   ```
4. Leia o QR code com a câmera (iOS) ou com o Expo Go (Android).

## Gerar o APK (Android, sem loja)

Exige uma conta gratuita na Expo.

```
npm install -g eas-cli
eas login
eas build -p android --profile production
```

Ao final, o EAS mostra um link para baixar o APK e instalar direto no aparelho. A URL da API (`https://appdeacoes.vercel.app`) já está nos perfis `production` e `preview` do `eas.json`, porque o `.env` local não vai para o build. Não é segredo: é só o endereço público da API. Projeto na Expo: `@francooo/analise-de-acoes`. O perfil `production` gera APK (não AAB) e aumenta o número de versão a cada build; o `preview` é igual, para testes internos.

## Estrutura

| Caminho | O que é |
|---|---|
| `src/app/` | Telas (Expo Router): `login`, `(tabs)/index` (Painel), `(tabs)/swing`, `(tabs)/buscar`, `acao/[code]` |
| `src/components/` | Peças de UI equivalentes às da web: cartões, selos, gráficos, painel de mercado, balões |
| `src/lib/api.ts` | Cliente da API v1 (token Bearer) |
| `src/lib/offline.ts` | Cache offline: respostas salvas no aparelho por 7 dias, faixa "Sem conexão" e detecção de rede |
| `src/lib/biometric.ts` · `src/components/lock.tsx` | Desbloqueio por digital ou rosto e tela de bloqueio |
| `src/lib/daily-reminder.ts` | Aviso diário local (19h, dias úteis), ligado no menu da conta |
| `src/lib/session.tsx` | Sessão: token no armazenamento seguro do aparelho; um 401 volta ao login |
| `src/lib/shared.ts` | Reexporta `web/src/lib/{format,glossary,market,types}.ts` (alias `@shared`) |
| `src/theme/` | Tokens de cor, raios e fontes (mesmos valores de `web/src/app/globals.css`) |

Formatação, rótulos, tons das notas e textos dos balões vêm do código da web, sem cópia. Uma mudança em `web/src/lib/format.ts` vale para os dois.
