# Servidor local e defesas de rede

> Estado: pronto · Área: gerenciador

## O que faz

O agente sobe um servidor HTTP só no próprio computador. Ele serve a janela (arquivos estáticos), a API da janela e os eventos ao vivo (SSE). Nenhum outro site e nenhum outro computador da rede conseguem chamá-lo.

## Regras

R1. Escuta só em `127.0.0.1`, porta `47821` por padrão.
R2. `Host` diferente de `127.0.0.1:<porta>` ou `localhost:<porta>` recebe 421 `host` (defesa contra DNS rebinding).
R3. Na API, `Origin` de fora ou `Sec-Fetch-Site` diferente de `same-origin` e `none` recebe 403 `origem`.
R4. Na API, sem cookie válido e sem `Authorization: Bearer <código secreto>`, a resposta é 401 `sem-sessao`.
R5. `/saude` responde sem autenticação: `{app, versao, pid}`.
R6. `POST /api/chamar/<método>`: o corpo é uma lista JSON de argumentos. Exige `Content-Type: application/json` (415 `tipo`), corpo de até 1 MB (413 `corpo`), JSON válido (400 `corpo`) e método conhecido (404 `metodo`). Outro verbo recebe 405.
R7. Resposta de uma chamada: 200 `{ok: true, valor}`; 403 `{erro: "confirmar"}` quando falta a chave da janela; 500 `{erro}` nos demais erros, com registro no log.
R8. `GET /api/eventos` abre o SSE. O primeiro evento é `pronto`, com a versão. Há um pulso a cada 25 s e `retry: 2000`.
R9. Eventos enviados: `state`, `job`, `progress`, `hw`, `usage`, `request`, `catalog`, `feed`, `update`, `account`.
R10. Toda resposta leva `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Cross-Origin-Opener-Policy` e `Cross-Origin-Resource-Policy` em `same-origin`, `Referrer-Policy: strict-origin-when-cross-origin` e `Permissions-Policy` sem câmera, microfone e localização.
R11. Todo HTML leva a CSP: `default-src 'self'`, sem script de fora, `frame-ancestors 'none'`, `object-src 'none'`, `base-uri 'none'`, `form-action 'none'`.
R12. A CSP libera imagens e mídia de `https://specialistagent.com.br` (valor fixo), fotos de `*.googleusercontent.com` e frames só dos players oficiais de vídeo.
R13. Arquivos estáticos: só `GET` e `HEAD`. Caminho que sai da pasta da janela recebe 403. Rota sem extensão que não existe devolve o `index.html`; com extensão, 404.
R14. `/assets/*` vai com cache imutável de 1 ano. O resto vai com `no-cache`.
R15. Ao parar, o servidor fecha os SSE e todas as conexões.

## Arquivos

- `apps/gerenciador/src/agente/servidor.ts:22` — porta, limites e CSP
- `apps/gerenciador/src/agente/servidor.ts:229` — conferência de origem
- `apps/gerenciador/src/agente/servidor.ts:236` — arquivos estáticos
- `apps/gerenciador/src/agente/servidor.ts:271` — rotas da API
- `apps/gerenciador/src/agente/servidor.ts:334` — entrada de cada pedido (Host, `/saude`, `/entrar`)
- `apps/gerenciador/src/agente/eventos.ts:9` — SSE
- `apps/gerenciador/src/shared/api.ts:98` — lista de eventos

## Testes

- `apps/gerenciador/tests/agente/agente.test.ts` — Host e `/saude`, 401 e 403 por origem, Authorization, CSP, saída da pasta, SSE.
- `apps/gerenciador/tests/agente/midia.test.ts` — frames só dos players, prévia só do site, `Referrer-Policy`.
- `scripts/conferir-agente.mjs` — confere as mesmas regras num agente instalado de verdade (workflow de instalação).

## Falhas conhecidas

- Cookie malformado derruba o pedido com 500: `lerCookie` faz `decodeURIComponent` sem `try`. `apps/gerenciador/src/agente/servidor.ts:107`
- A origem do site é fixa na CSP. Um catálogo com outro `site` deixa as prévias bloqueadas. `apps/gerenciador/src/agente/servidor.ts:36`
- A porta é fixa. Com a 47821 ocupada por outro programa, o agente não sobe; o terminal só avisa (`packages/cli/src/commands/agente.ts:50`). O site e os links também assumem a 47821.
