# Demonstração e prévia da janela

> Estado: pronto · Área: gerenciador

## O que faz

A mesma janela roda sem agente, com dados de exemplo. Serve para desenvolver as telas, tirar capturas e rodar os testes de interface. Não entra no pacote publicado.

## Regras

R1. A flag de build `__SA_DEMO__` troca a API real pela de demonstração. No app de verdade (`vite.config.ts`, flag `'false'`) a demonstração nem entra no build.
R2. A demonstração usa o catálogo real (`catalog/catalog.json`) e dados falsos de instalados, situação, uso, PC, fila, versões, novidades e conta. "Na web" guarda tudo só na memória.
R3. Na demonstração não há chave da janela, nem service worker.
R4. Cenários pela URL: `?cenario=conta` (conta ligada), `?cenario=atualizacao` (versão nova pronta), `?cenario=limpo` (sem afiliado). Aceita vários, separados só por vírgula: espaço depois da vírgula não é tirado e o nome não casa.
R5. `npm run demo` (em `apps/gerenciador`) serve a demonstração em `http://localhost:5199`, porta fixa. `npm run demo:build` gera a demonstração em `apps/gerenciador/dist-demo/`.
R6. `npm run previa` gera `apps/gerenciador/dist-previa/app-previa.html`: um HTML só, com o código, os estilos e as fontes dentro, e título `Specialist Agent App`. Na raiz, `npm run app:previa` gera os dados antes.
R7. Na demonstração, `boot` devolve `demo: true`, e links para fora abrem em aba nova pelo próprio navegador, sem passar pelo `open` da API.
R8. Os testes de interface montam a janela sobre a API de demonstração (`createDemoApi`). `vitest.config.ts` liga `__SA_DEMO__` em todos os testes do gerenciador. A exceção é `janela.test.tsx`, que também testa a API real (`criarApiHttp`, `reivindicarJanela`) com `fetch` falso.
R9. Rodar o gerenciador de verdade a partir do código: `npm run app` (raiz) gera os dados (`scripts/dados.mjs`), empacota a CLI e abre o gerenciador sem instalar; `npm run app -- --instalar` instala como o `npx`.
R10. Sem `--instalar`, se um agente instalado já estiver no ar, é ele que atende: pare antes com `specialist-gerenciador agente parar`. Com `--instalar`, um agente no ar com versão menor que a do código é desligado e religado.
R11. Na demonstração, os pedidos pela URL (`?instalar`, `?codigo`, `?remover`, `?desligar`, `?voltar`) valem como no app.
R12. Na demonstração, a versão mostrada é a de `apps/gerenciador/package.json`.
R13. Instalados de exemplo que apontam para um item fora do catálogo real são descartados; os sem item de catálogo ficam.

## Arquivos

- `apps/gerenciador/src/interface/src/api/client.ts:5` — escolha entre API real e demonstração
- `apps/gerenciador/src/interface/src/api/demo/index.ts:18` — cenários, versão e API falsa
- `apps/gerenciador/src/interface/src/api/demo/data.ts:60` — dados de exemplo; filtro pelo catálogo
- `apps/gerenciador/src/interface/src/api/demo/jobs.ts`, `apps/gerenciador/src/interface/src/api/demo/account.ts`, `apps/gerenciador/src/interface/src/api/demo/versoes.ts` — fila, conta e versões falsas
- `apps/gerenciador/src/interface/src/main.tsx:51` — sem service worker nem chave na demonstração; pedidos pela URL
- `apps/gerenciador/src/interface/src/components/ExternalLink.tsx:24` — link para fora na demonstração
- `apps/gerenciador/vite.demo.config.ts:12` — flag, porta, saídas e fontes embutidas
- `apps/gerenciador/scripts/previa.mjs:13` — HTML único
- `scripts/app.mjs:15` — rodar o gerenciador do código
- `packages/cli/src/agente/abrir.ts:49` — religar agente mais velho que está no ar

## Testes

- `apps/gerenciador/tests/interface/*.test.tsx` — a janela sobre a demonstração.
- `apps/gerenciador/tests/interface/janela.test.tsx:19` — API real com `fetch` falso, inclusive o 403 `confirmar`.
- Sem teste para os cenários (R4), a prévia (R6) e `npm run app` (R9, R10).

## Falhas conhecidas

- Nenhum teste de interface roda contra o agente de verdade: a API real só é provada com `fetch` falso (`apps/gerenciador/tests/interface/janela.test.tsx:35`). Um desvio entre agente e janela só aparece nos testes do agente.
- O comentário de `demo/index.ts` ainda fala em `window.sa (preload)`, do tempo do Electron. `apps/gerenciador/src/interface/src/api/demo/index.ts:2`
- O comentário diz que `limpo` tira patrocínio e afiliado, mas o código só esvazia `afiliados` (`apps/gerenciador/src/interface/src/api/demo/index.ts:17`, `:51`).
- A versão do cenário `atualizacao` é fixa em `1.1.0`, menor que a atual. `apps/gerenciador/src/interface/src/api/demo/index.ts:36`
