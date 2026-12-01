# Servidor local e defesas de rede

> Estado: parcial · Área: gerenciador

## O que faz

O agente sobe um servidor HTTP só no próprio computador. Ele serve a janela (arquivos estáticos), a API da janela e os eventos ao vivo (SSE). Nenhum outro site e nenhum outro computador da rede conseguem chamá-lo. Entrada, cookie e chave da janela estão em [Sessão, código secreto e chave da janela](sessao-e-chave-da-janela.md); `/api/pedido`, em [Pedidos externos](pedidos-externos.md).

## Regras

R1. Escuta só em `127.0.0.1`, porta `47821` por padrão. Com ela ocupada (outro usuário, outro programa), tenta as 9 seguintes (`FAIXA_DE_PORTAS`) e grava a que valeu em `agente.json`. Sem porta livre na faixa, o início falha com `EADDRINUSE` e o agente registra `o agente não subiu` com a causa no `agente.log`. Só um agente por usuário sobe: a trava `agente.json.lock` (veja `docs/specs/nucleo/cli-abrir-e-agente.md`, R23) impede o segundo, para a faixa de portas não gerar agentes órfãos; no Windows, `EACCES` também passa à porta seguinte. Qualquer falha de subida vai ao `agente.log`. O CLI lê a porta do `agente.json` e só trata como agente o processo cujo pid é o do `agente.json`: a quem não é, nunca manda o código secreto.
R2. `Host` diferente de `127.0.0.1:<porta>` ou `localhost:<porta>` recebe 421 `host` (defesa contra DNS rebinding).
R3. Na API, `Origin` de fora ou `Sec-Fetch-Site` diferente de `same-origin` e `none` recebe 403 `origem`.
R4. Na API, sem cookie válido e sem `Authorization: Bearer <código secreto>`, a resposta é 401 `sem-sessao`. O cookie se chama `sa_sessao_<porta>` (dois agentes no mesmo navegador não pisam um no outro) e só vale se o pedido se diz da própria janela (`Origin` deste endereço ou `Sec-Fetch-Site: same-origin`); o `Bearer` não tem essa exigência. Cookie com `%` malformado, que o `decodeURIComponent` recusa, conta como cookie ausente: 401 `sem-sessao`, nunca 500, e a janela entra de novo pelo `/entrar`.
R5. `/saude` responde sem autenticação: `{app, versao, pid}`.
R6. `POST /api/chamar/<método>`: o corpo é a lista de argumentos; corpo que não é lista vira `[]`, sem erro. Nome com caractere fora de `[A-Za-z]` recebe 404 `nao-achei`; método fora da lista do agente, 404 `metodo`. `Accept-Language` vira `ctx.idiomas`, sem os pesos `;q=`.
R7. Resposta de uma chamada: 200 `{ok: true, valor}`; 403 `{erro: "confirmar"}` quando falta a chave da janela; 400 `{erro: "avisos"}` quando o `install` de uso avançado chega sem a marca "li os avisos"; 400 `{erro: "argumento"}` quando o argumento é inválido (registro de aviso); 500 `{erro: "interno"}` nos demais erros, com a causa no log (sem o caminho da pasta do usuário) e nunca na resposta. O idioma e a chave da janela de cada chamada valem só para ela, mesmo com outras rodando ao mesmo tempo.
R8. `GET /api/eventos` abre o SSE. O primeiro evento é `pronto`, com a versão. Há um pulso a cada 25 s e `retry: 2000`.
R9. Eventos enviados: `state`, `job`, `jobs`, `progress`, `hw`, `usage`, `request`, `catalog`, `feed`, `update`, `account`.
R10. Toda resposta leva `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Cross-Origin-Opener-Policy` e `Cross-Origin-Resource-Policy` em `same-origin`, `Referrer-Policy: strict-origin-when-cross-origin` e `Permissions-Policy` sem câmera, microfone e localização.
R11. Todo HTML leva a CSP: `default-src`, `script-src`, `font-src`, `connect-src`, `manifest-src` e `worker-src` em `'self'`; `style-src 'self' 'unsafe-inline'`; `frame-ancestors 'none'`, `object-src 'none'`, `base-uri 'none'`, `form-action 'none'`.
R12. A CSP libera imagens `data:`, imagens e mídia de `https://specialistagent.com.br` (valor fixo), fotos de `*.googleusercontent.com` e frames só dos players oficiais de vídeo.
R13. Arquivos estáticos: só `GET` e `HEAD` (405 `metodo`). URI malformada ou com `\0` recebe 400 `caminho`. O caminho é normalizado a partir da raiz da janela: `..` não sai da pasta. Arquivo que não existe: com extensão, 404 `nao-achei`; sem extensão, o `index.html`. Sem pasta da janela ou sem `index.html`, página HTML 404.
R14. `/assets/*` vai com cache imutável de 1 ano. O resto vai com `no-cache`. `/sw.js` leva `Service-Worker-Allowed: /`.
R15. Ao parar, o servidor fecha os SSE e todas as conexões.
R16. Na API, todo pedido que não é `GET /api/eventos` tem de ser `POST`; outro verbo recebe 405 `metodo`. Antes de olhar a rota, o `POST` exige `Content-Type: application/json` (415 `tipo`), corpo de até 1 MB (413 `corpo`) e JSON válido (400 `corpo`). Corpo vazio vale como `null`. Rota de API que não existe recebe 404 `nao-achei`.
R17. `POST /api/nova-janela` chama `aoPedirJanela` (o agente abre uma janela pelo `/entrar`) e responde 200. Pedidos em menos de 15 s do anterior respondem 200 sem abrir outra janela. `POST /api/desligar` responde 200 e chama `aoDesligar` 50 ms depois.
R18. Quando a última conexão SSE fecha, o servidor chama `aoFicarSemJanelas` (o agente usa para a troca automática de versão).
R19. Erro não tratado num pedido: 500 `{erro: "interno"}` e log `pedido falhou`; se os cabeçalhos já saíram, a conexão é cortada. `keepAliveTimeout` é de 5 s.

## Arquivos

- `apps/gerenciador/src/agente/servidor.ts:23` — porta, limites e CSP
- `apps/gerenciador/src/agente/servidor.ts:111` — leitura do cookie
- `apps/gerenciador/src/agente/servidor.ts:182` — leitura do corpo (limite de 1 MB)
- `apps/gerenciador/src/agente/servidor.ts:256` — conferência de origem
- `apps/gerenciador/src/agente/servidor.ts:263` — arquivos estáticos; o 403 de `:274` é uma segunda barreira que a normalização de `:273` deixa sem uso
- `apps/gerenciador/src/agente/servidor.ts:298` — rotas da API
- `apps/gerenciador/src/agente/servidor.ts:377` — entrada de cada pedido (Host, `/saude`, `/entrar`)
- `apps/gerenciador/src/agente/servidor.ts:404` — subir e parar, erro não tratado
- `apps/gerenciador/src/agente/eventos.ts:9` — SSE
- `apps/gerenciador/src/shared/api.ts:104` — lista de eventos

## Testes

- `apps/gerenciador/tests/agente/agente.test.ts` — Host e `/saude`, 401 e 403 por origem, 415, 404 de método, Authorization, CSP, cache de `/assets`, segredo fora da pasta não vaza (sem conferir o status), 404 com extensão, SSE.
- `apps/gerenciador/tests/agente/midia.test.ts` — frames só dos players, prévia só do site, `Referrer-Policy`.
- `scripts/conferir-agente.mjs` — confere as mesmas regras num agente instalado de verdade (workflow de instalação).
- 405, 400 `caminho` e `/sw.js` não têm teste. O 413, o 400 `argumento`, o 500 `interno`, a faixa de portas, a junção de `/api/nova-janela`, o cookie sem Origin e o cookie malformado (`apps/gerenciador/tests/agente/agente.test.ts:197`) têm (`agente.test.ts`); a reconexão dos eventos, `tests/interface/eventos.test.ts`.

## Falhas conhecidas

- O cookie da janela não tem escopo de porta: outro servidor local, numa porta diferente de `127.0.0.1`, também o recebe quando a pessoa o visita. A exigência de `Origin` ou `Sec-Fetch-Site` barra só quem repete o cookie fora de um navegador; quem forja os cabeçalhos ainda lê o estado. Fechar de vez pede tirar a sessão do cookie e mandá-la num cabeçalho guardado pela janela (decisão de produto: a janela sem chave hoje lê o estado só com o cookie).
- A origem do site é fixa na CSP. Um catálogo com outro `site` deixa as prévias bloqueadas. `apps/gerenciador/src/agente/servidor.ts:43`
- O site e os links `?instalar=` assumem a porta 47821: com o agente numa porta seguinte, só o terminal (`abrir`) e o atalho, que leem a porta do `agente.json`, levam à janela certa.
