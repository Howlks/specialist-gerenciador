# Conector hospedado

> Estado: planejado · Área: núcleo e operação

## O que faz

Um conector MCP por HTTP deixa a IA buscar no catálogo e ler skills sem instalar nada. Só lê o catálogo público e o conteúdo de skill publicado; nunca muda a máquina de quem usa.
Fica desligado até alguém publicar: o repositório traz o código e os testes, e nenhum workflow o publica.
Sai da divisão de `planejado/instalar-pela-web.md`, que gera o conteúdo lido aqui.

## Regras

**Protocolo e ferramentas**

R1. `apps/conector/` é um servidor MCP por HTTP (Streamable HTTP, `POST /mcp`), com os protocolos, métodos, erros e formato de resposta de `nucleo/conector-mcp.md` R2 a R5. Responde em `application/json`, sem sessão (`Mcp-Session-Id`); notificação dá 202 sem corpo, e `GET /mcp` dá 405. `search_catalog`, `get_item` e `list_packs` devolvem o mesmo JSON do conector local para o mesmo catálogo e idioma, menos `runsOnThisPC`, que não existe no hospedado, e `tip`, que só cita ferramentas do hospedado. O idioma vem do parâmetro `lang` do endereço: `pt` dá português; outro valor ou nenhum, inglês.
R2. `achar_skills` e `carregar_skill` leem só o conteúdo que o passo da R6 de `planejado/instalar-pela-web.md` gera (as mesmas pastas, no mesmo commit, com o mesmo filtro de licença e de segurança), copiado para `apps/conector/dist/conteudo.json` por `npm run conector:montar`. Nenhuma ferramenta faz pedido de rede, nem ao próprio site. `achar_skills({ tarefa, limite })` (`limite` de 1 a 10, padrão 5) indexa o `name` e a `description` do cabeçalho de cada `SKILL.md` e as `cats` do item, ordena com `criarIndice` e `buscar` (`packages/core/src/controlador/ranking.ts:93`) e devolve `itens[]` (`id` no formato `<item>/<pasta>`, `nome`, `resumo` até 160 caracteres, `item`, `seguranca` com o nível efetivo, `licenca`) e `dica`. `carregar_skill({ id, arquivo })` devolve `instrucoes` (o `SKILL.md` sem o cabeçalho, cortado em 60000 caracteres com `\n[...]`), `commit`, `licenca` e `arquivos` (até 40 caminhos); com `arquivo`, devolve o texto desse arquivo, com o mesmo corte. `id` desconhecido ou `arquivo` fora da pasta da skill dá `isError: true`.
R3. Os nomes `achar_skills` e `carregar_skill` são os mesmos do conector local, com descrição própria no hospedado: dizem que leem o catálogo público no commit analisado, sem citar biblioteca nem "user's stored skills".
R4. `tools/list` devolve exatamente `search_catalog`, `get_item`, `list_packs`, `achar_skills` e `carregar_skill`; `check_pc`, `install_plan`, `open_in_app` e `ativar_perfil` dão `-32602` `Unknown tool: <nome>`.

**Sem registro de quem usa**

R5. Sem conta e sem registro: o servidor não lê `Authorization` nem cookie e não grava IP, cabeçalho nem argumento de chamada, nem no log; os únicos dados guardados são contadores numéricos: o do dia e, quando a contagem de `planejado/ranking-por-instalacao.md` entra, um por item. Limite: `SA_CONECTOR_LIMITE` chamadas `tools/call` por dia (UTC); vazio ou `0` é sem limite. Acima dele, `tools/call` não roda a ferramenta e devolve `isError: true` com o endereço do site (`config.marca.url`).

**Onde roda e como ligar**

R6. O código usa só APIs de runtime de Worker (`fetch(request, env)`), sem `node:*` e sem `core/node/*`. O contador é uma interface (`somar(chave)`; a chave do dia é `dia:AAAA-MM-DD` e a de `planejado/ranking-por-instalacao.md`, `item:<id>`): o Worker usa o binding `CONTADOR`; sem o binding, ou rodando local, fica em memória. `apps/conector/src/node.ts` serve o mesmo código em `127.0.0.1`, porta `SA_CONECTOR_PORTA` (padrão 8787), para teste e uso local.
R7. Desligado por padrão: nenhum arquivo de `.github/workflows` publica `apps/conector/`. Para ligar, quem tem a conta na plataforma escolhida: cria o Worker, liga o binding `CONTADOR`, define `SA_CONECTOR_LIMITE`, desliga o registro de acesso da plataforma quando ela deixar, publica `apps/conector/dist/worker.js` e só então muda `site/paginas-legais.md` e o texto do site para dizer que o conector guarda apenas a contagem de chamadas do dia.

## Arquivos

- novo: `apps/conector/src/worker.ts`, `apps/conector/src/node.ts` — servidor MCP por HTTP e entrada local
- novo: `apps/conector/scripts/montar.mjs` — gera `dist/conteudo.json` e `dist/worker.js`
- novo: `packages/core/src/mcp-catalog.ts` — ferramentas de catálogo, tiradas de `packages/cli/src/mcp/tools.ts:192`, sem `node:*`
- `packages/cli/src/mcp/tools.ts:192` — passa a usar `packages/core/src/mcp-catalog.ts`

## Testes

- `apps/conector/test/conector.test.ts` (novo) — R1 a R6: só as cinco ferramentas, `search_catalog`, `get_item` e `list_packs` iguais às do conector local menos `runsOnThisPC` e `tip`, 202 e 405, `fetch` trocado por um que lança sem quebrar nada, formato de `achar_skills` e `carregar_skill`, `arquivo` com `..` recusado, limite com contador injetado, pedido com `Authorization` e cookie igual a um sem, `console` sem o pedido, nenhum `node:` no worker.
- `packages/core/test/mcp-catalog.test.ts` (novo) — R1: as três ferramentas em memória, sem `node:*`.

## Falhas conhecidas

- `packages/cli/src/mcp/tools.ts:4-21` importa no topo `node:fs`, `node:os`, o hardware, o agente e o controlador; `get_item` usa o hardware de quem roda (`packages/cli/src/mcp/tools.ts:221`); `achar_skills` e `carregar_skill` leem a biblioteca local (`packages/core/src/node/controlador/controlador.ts:352`, `:379`) e a descrição fala de "user's stored skills" (`packages/cli/src/mcp/controlador.ts:10`). `nucleo/conector-mcp.md` R1 (só stdio) e R11 (`LANG`) mudam com a R1.
- Fora desta spec: publicar o conector por workflow (com a trava `SA_AUTOMACAO`), que só vale depois de alguém criar a conta na plataforma. A contagem de instalações de `planejado/ranking-por-instalacao.md` usa o mesmo Worker, sem guardar IP.
- Fora desta spec: o site mostrar o endereço do conector, que pede `app.conector` em `data/config.json`.
- A confirmar antes de construir: quais clientes MCP carregam a extensão de skills (`skills/list`, `skills/get`), que volta como regra quando existir. Sessão do Claude Code na nuvem não instala plugin do repositório: ali o caminho é este conector ou a skill na conta.
