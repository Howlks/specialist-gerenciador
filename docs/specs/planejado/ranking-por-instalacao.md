# Ranking por instalação real

> Estado: planejado · Área: núcleo

## O que faz

Quem quiser liga, no gerenciador, uma contagem anônima: a cada item do catálogo instalado, o agente manda o id do item e nada mais. Os totais voltam no catálogo público e alimentam a ordem "Mais instalados" no site e no gerenciador e o número na ficha do item. Sem conta, sem id de máquina e sem nome de projeto. O conselheiro (`planejado/conselheiro.md`) não coleta nada. O servidor é construído aqui e fica desligado até alguém publicá-lo (R23).

## Regras

**Ligar**
R1. Novo ajuste `contar`, padrão `false`, em `~/.specialist-agent/app-settings.json`. Só o booleano `true` liga; outro valor lido do arquivo vale desligado. Muda `gerenciador/ajustes.md` R1 e R3.
R2. A chamada `settings` com `contar: true` exige a chave da janela, como as de `gerenciador/confirmacao-na-janela.md` R1: sem ela, recusa com `PrecisaConfirmar` e nada muda. Pedido do site, do terminal ou do conector MCP não liga. `contar: false` não exige.
R3. Só a tela de Ajustes mostra a opção, desligada de início, com o que é enviado (R7) e o que não é. Instalar, atualizar ou abrir uma tela não a liga, e nenhuma pergunta aparece fora dela.
R4. Com `DO_NOT_TRACK=1` ou `SA_NO_NET` no ambiente do agente, nada é enviado, mesmo com `contar` ligado.

**Coletar**
R5. Com `contar` ligado, ao fim de uma tarefa `install` (`onJobDone`), o agente manda uma contagem por item com resultado `ok` (o critério do `registry.mark`) cujo id está no catálogo carregado. Dependência instalada pela tarefa conta. `manual`, `error`, atualizar, ligar, desligar, remover, voltar versão, "Já tenho" e o que o scan acha não contam.
R6. Item que já estava em `registry.items` antes da tarefa não conta. Remover e instalar de novo conta outra vez.
R7. Um `POST` por item, em JSON, com o corpo `{ "v": 1, "item": "<id>" }` e só isso. Sem cookie, sem `authorization` e sem versão do agente, sistema, IA, projeto, caminho, data, idioma ou id gerado.
R8. O endereço é a constante `CONTAGEM_URL` em `contagem.ts`, `https://` e vazia até alguém publicar o servidor (R23). Vazia, nada é enviado, mesmo com `contar` ligado. Não vem do catálogo, do feed nem de variável de ambiente.
R9. Falha, resposta de erro ou mais de 5 s: some em silêncio, sem nova tentativa e sem fila. O envio não espera: não atrasa o `rescan` nem muda o resultado da tarefa.
R10. A contagem só grava no disco o ajuste `contar`. Não lê `usage.json` nem o histórico do Claude Code.

**Publicar**
R11. `scripts/instalacoes.mjs` (novo) lê o total por item em `contagem.leitura` de `data/config.json` (`https://`, vazio de início; vazio, o script não faz nada) e grava `data/instalacoes.json` (`{ atualizadoEm, itens: { <id>: n } }`), só com id do catálogo e inteiro maior que 0. Falha na leitura mantém o arquivo e não derruba a Action. Roda antes do build em "Atualizar catálogo", e o `git add` inclui o arquivo.
R12. `montarCatalogoPublico` põe `inst` no item só com total de pelo menos 10 (constante `INST_MINIMO`). Abaixo disso, ou sem o arquivo, o item fica sem `inst` e o catálogo sai igual ao de hoje (`operacao/pipeline-de-dados.md` R14). Muda `nucleo/catalogo-formato.md` R5 e `operacao/pipeline-de-dados.md` R1 e R4.
R13. `inst` é campo do item, fora de `gh`. `normalizeCatalog` não o completa: ausente é "sem dado", nunca 0 na tela. O total é o acumulado, sem janela de tempo.

**Mostrar**
R14. Nova ordem `instalacoes` ("Mais instalados" / "Most installed"): `inst` maior primeiro, ausente vale 0, desempate por estrelas. Entra pela URL (`ordem=instalacoes`). Muda `nucleo/filtros-e-busca.md` R4, `site/explorar-e-filtros.md` R3 e `gerenciador/tela-descobrir.md` R2.
R15. No pack, o valor é a soma de `inst` dos itens, como as estrelas (`nucleo/filtros-e-busca.md` R12).
R16. Os seletores do Explorar, dos Packs e do Descobrir só oferecem a ordem quando algum item do catálogo carregado tem `inst`. O link com `ordem=instalacoes` vale mesmo sem dado.
R17. A ficha mostra "instalações contadas" com o número, só com `inst`: na confiança da gaveta do site (muda `site/gaveta-do-item.md` R12) e nos números da gaveta do gerenciador (muda `gerenciador/gaveta-e-midia.md` R10). O texto diz que conta só quem ligou a opção; nunca chama o número de total.

**Dizer o que se coleta**
R18. A política de privacidade e os textos que hoje afirmam "sem telemetria" passam a citar a contagem opcional, desligada de início, o que ela envia (R7) e que só funciona depois de o projeto publicar o servidor. Do servidor, dizem só o que o código dele faz (R20). Muda `site/paginas-legais.md` R7.

**Servidor (desligado até publicar)**
R19. `apps/conector` (o mesmo Worker de `planejado/conector-hospedado.md`, que o cria; esta spec acrescenta as rotas) atende `POST /contar`: só `Content-Type: application/json`, corpo de até 200 bytes e exatamente as chaves `v` (valor 1) e `item` (texto de `^[a-z0-9][a-z0-9._-]{0,63}$`). Corpo fora disso: 400. Outro método: 405. Certo: 204, sem corpo.
R20. O pedido só soma 1 a um contador por id (chave `item:<id>` do `CONTADOR` de `planejado/conector-hospedado.md` R6). Sem linha por pedido; o código não lê nem guarda IP, cabeçalho, cookie ou data, e não escreve o pedido no `console`.
R21. Limite por minuto, sem usar IP: 30 pedidos por id e 300 no total. Acima, 429 e o pedido não conta. Relógio e contador são injetáveis no teste.
R22. `GET /instalacoes` devolve `{ "itens": { "<id>": n } }` só com n maior que 0, com `Cache-Control: public, max-age=3600` e sem cookie.
R23. Nada liga sozinho: `CONTAGEM_URL` e `contagem.leitura` ficam vazios e o repositório não publica o Worker. Para ligar: publicar `apps/conector` (`wrangler deploy`), pôr o endereço nas duas e lançar nova versão do agente.

## Arquivos

- `apps/gerenciador/src/agente/controller.ts:236` — `onJobDone`: envio depois de `registry.mark` (R5, R6, R9)
- `apps/gerenciador/src/agente/contagem.ts` (novo) — monta e manda o pedido (R4, R7 a R9)
- `apps/gerenciador/src/agente/store.ts:10` — `AJUSTE_VALIDO` ganha `contar`; `apps/gerenciador/src/agente/rpc.ts:219` — `settings` pede a chave (R1, R2)
- `apps/gerenciador/src/agente/store.ts:7` e `apps/gerenciador/src/shared/types.ts:10` — padrão e tipo (R1)
- `apps/gerenciador/src/interface/src/features/settings/SettingsScreen.tsx:79` — a opção (R3)
- `scripts/instalacoes.mjs` (novo), `data/config.json` e `.github/workflows/atualizar-catalogo.yml:29` — leitura semanal (R11)
- `scripts/catalogo-publico.mjs` e `scripts/dados.mjs` — `inst` no catálogo público (R12)
- `packages/core/src/types.ts:59`, `packages/core/src/catalog.ts:112`, `packages/core/src/filtros.ts:25`, `:247`, `:477` e `filtros-textos.ts:73` — campo `inst` e ordem (R13 a R15)
- `apps/web/src/features/explorar/Explorar.tsx:100`, `apps/web/src/features/packs/Packs.tsx:77`, `apps/web/src/features/gaveta/Confianca.tsx:18`, `apps/gerenciador/src/interface/src/features/discover/DiscoverScreen.tsx:151` e `apps/gerenciador/src/interface/src/features/drawer/CatalogDetails.tsx:53` — seletores e número (R16, R17)
- `apps/web/src/features/legal/app.ts:10`, `transparencia.ts:54`, `apps/web/src/features/legal/seguranca.ts:108`, `privacidade.ts` e `apps/web/src/lib/i18n/textos/apoio.ts:38`, `apps/web/src/lib/i18n/textos/inicio.ts:76` — textos (R18)
- `apps/conector/src/contagem.ts` (novo) — rotas, limite e contador por id, atrás de uma interface `Contador` com versão em memória (R19 a R23)

## Testes

- **Ligar:** `apps/gerenciador/tests/agente/agente.test.ts` — padrão desligado; `"sim"` não liga; `contar: true` sem a chave é recusado e com ela passa; `DO_NOT_TRACK` e `SA_NO_NET` calam (R1 a R4).
- **Coletar:** `apps/gerenciador/tests/agente/contagem.test.ts` (novo) — `fetch` falso: `install` com um `ok`, um `manual` e um já em `registry.items` manda um pedido só, com corpo e cabeçalhos exatos; sem `contar` ou com `CONTAGEM_URL` vazia, nenhum; `fetch` que falha ou trava não muda a tarefa nem o disco (R5 a R10).
- **Servidor:** `apps/conector/test/contagem.test.ts` (novo) — 204, 400 e 405; nada de IP, cabeçalho ou `console` gravado; 31º pedido do id e 301º no total dão 429; `GET /instalacoes` sem zeros e com cache (R19 a R22).
- **Publicar:** `tests/test-instalacoes.mjs` (novo) e `apps/web/test/dados.test.ts` — id fora do catálogo e total inválido descartados; `contagem.leitura` vazio não lê; `inst` só com o mínimo; sem o arquivo, `catalog/catalog.json` igual ao de hoje (R11 a R13).
- **Mostrar:** `packages/core/test/filtros.test.ts`, `apps/web/test/explorar.test.tsx`, `apps/gerenciador/tests/interface/descobrir.test.tsx` e `apps/web/test/componentes.test.tsx` — ordem, desempate, pack, opção só com dado, ficha com e sem `inst` (R14 a R17).
- **Dizer:** `apps/web/test/legal.test.ts` — nenhum texto afirma "sem telemetria" sem citar a contagem (R18).

## Falhas conhecidas

- A sugestão "Os mais instalados" é uma lista fixa de 6 ids, e o rótulo promete outra coisa. `apps/gerenciador/src/interface/src/features/installed/suggestion-rules.ts:11`, `apps/gerenciador/src/interface/src/i18n/pt/base.ts:202`
- O site é estático, sem servidor do projeto para guardar a contagem (`operacao/publicacao-do-site-e-manutencao.md`).
- A chamada `settings` já pede a chave da janela para todo ajuste (`gerenciador/confirmacao-na-janela.md` R1): `contar: true` já fica coberto. A R2 daqui deixa `contar: false` sem a chave, e o código de hoje pede a chave também nesse caso. `apps/gerenciador/src/agente/rpc.ts:221`
- O `git add` da Action lista os arquivos um a um: `data/instalacoes.json` ficaria fora do commit. `.github/workflows/atualizar-catalogo.yml:45`
- Cinco textos dizem que não há telemetria. `apps/web/src/features/legal/app.ts:10`, `apps/web/src/features/legal/transparencia.ts:54`, `apps/web/src/features/legal/seguranca.ts:108`, `apps/web/src/lib/i18n/textos/apoio.ts:38`, `apps/web/src/lib/i18n/textos/inicio.ts:76`
- Sem `CONTAGEM_URL`, a opção de Ajustes liga e nada acontece, e a tela não avisa (R8).
- O limite de R21 não vê quem manda: um script devagar ainda infla um id; R12 só esconde o número pequeno. suspeita: a hospedagem do Worker registra IP em log próprio, fora do código (R20).
- Fora desta spec: trocar a lista fixa "Os mais instalados" por `inst` muda `gerenciador/tela-instalados.md` R19; spec própria, depois que houver dado.
- Fora desta spec: contar pelo terminal (`nucleo/cli-instalar.md`), com a mesma opção `contar`; é a próxima a escrever e ainda não tem dona. Script e .zip do site e instalar pela web: `planejado/instalar-pela-web.md`. Controlador no Cursor e no Codex: `planejado/gerenciar-cursor-e-codex.md`.
- Fora desta spec: o conselheiro usa o total por item como desempate de `instalar`, antes das estrelas (R5 de `planejado/conselheiro.md` ganha `inst`); ele não coleta nada.
