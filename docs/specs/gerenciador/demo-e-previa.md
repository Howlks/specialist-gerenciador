# Demonstração e prévia da janela

> Estado: pronto · Área: gerenciador

## O que faz

A mesma janela roda sem agente, com dados de exemplo. Serve para desenvolver as telas, tirar capturas e rodar os testes de interface. Não entra no pacote publicado.

## Regras

R1. A flag de build `__SA_DEMO__` troca a API real pela de demonstração. No app de verdade a demonstração nem entra no build.
R2. A demonstração usa o catálogo real (`catalog/catalog.json`) e dados falsos de instalados, situação, uso, PC, fila, versões e conta.
R3. Na demonstração não há chave da janela, nem service worker.
R4. Cenários pela URL: `?cenario=conta` (conta ligada), `?cenario=atualizacao` (versão nova pronta), `?cenario=limpo` (sem afiliado). Aceita vários, separados por vírgula.
R5. `npm run demo` (em `apps/gerenciador`) serve a demonstração em `http://localhost:5199`, porta fixa.
R6. `npm run previa` gera `apps/gerenciador/dist-previa/app-previa.html`: um HTML só, com o código e os estilos dentro. Na raiz, `npm run app:previa` gera os dados antes.
R7. Na demonstração, links para fora abrem em aba nova pelo próprio navegador.
R8. Os testes de interface rodam sobre a API de demonstração.
R9. Rodar o gerenciador de verdade a partir do código: `npm run app` (raiz), que empacota a CLI e abre o gerenciador sem instalar; `npm run app -- --instalar` instala como o `npx`.
R10. Se um agente instalado já estiver no ar, é ele que atende: pare antes com `specialist-agent agente parar`.

## Arquivos

- `apps/gerenciador/src/interface/src/api/client.ts:5` — escolha entre API real e demonstração
- `apps/gerenciador/src/interface/src/api/demo/index.ts:17` — cenários e API falsa
- `apps/gerenciador/src/interface/src/api/demo/data.ts` — dados de exemplo
- `apps/gerenciador/src/interface/src/api/demo/jobs.ts` — fila falsa
- `apps/gerenciador/vite.demo.config.ts:12` — flag e porta
- `apps/gerenciador/scripts/previa.mjs:13` — HTML único
- `scripts/app.mjs` — rodar o gerenciador do código

## Testes

- `apps/gerenciador/tests/interface/*.test.tsx` — todos usam a demonstração.

## Falhas conhecidas

- Os testes de interface provam a janela contra a API falsa, não contra o agente. Um desvio entre as duas (por exemplo, o 403 `confirmar`) só aparece nos testes do agente.
- O comentário de `demo/index.ts` ainda fala em `window.sa (preload)`, do tempo do Electron. `apps/gerenciador/src/interface/src/api/demo/index.ts:2`
- A versão do cenário `atualizacao` é fixa em `1.1.0`, menor que a atual.
