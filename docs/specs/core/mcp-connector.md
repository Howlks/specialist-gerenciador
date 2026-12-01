# Conector MCP

> Estado: pronto · Área: núcleo

## O que faz

`specialist-agent mcp` é um servidor MCP por stdio. A IA busca no catálogo, confere o PC, monta o plano e manda o pedido ao gerenciador. As ferramentas do controlador de contexto acham e carregam itens guardados.

## Regras

R1. Transporte: JSON-RPC por stdin e stdout, uma mensagem por linha. Só stdio; não há servidor remoto (HTTP).
R2. Protocolos aceitos: `2025-06-18`, `2025-03-26`, `2024-11-05`. Outro pedido recebe `2025-06-18`.
R3. Só a capacidade `tools`. Métodos: `initialize`, `ping`, `tools/list`, `tools/call`. Outro método: erro `-32601`. Ferramenta desconhecida no `tools/call`: erro `-32602` `Unknown tool: <nome>`.
R4. Linha que não é JSON: erro `-32700`. JSON que não é objeto: erro `-32600`. Os dois saem com `id: null`. O conector não cai.
R5. Ferramenta que lança erro devolve texto `Error: ...` com `isError: true`. Ferramenta que devolve `{ error }` sem lançar sai com `isError: true` e o JSON como texto.

| Ferramenta | Parâmetros | Devolve |
| --- | --- | --- |
| `search_catalog` | `query`*, `kind`, `limit` (cortado entre 1 e 30, padrão 10) | `total`, `items[]` (id, name, kind, summary, stars, official, security, worksIn, advancedUse), `tip` |
| `get_item` | `id`* | cartão, repo, whatItDoes, howToUse, note, advancedWarning, advancedPacks, level, runsOnThisPC, license, lastChange, securityCheck, packs |
| `list_packs` | `theme` | `themes`, `packs[]` com itens e avisos de uso avançado |
| `check_pc` | nenhum | system, graphicsCard, graphicsMemoryGB, ramGB, appsThatUseGPU, runsWell, atTheLimit, wontRun, unknown |
| `install_plan` | `ids[]`* (sem limite no servidor) | system, `advancedUse`, folder, `unknown`, prerequisites, items com passos, `howToInstall` |
| `open_in_app` | `ids[]`* (sem limite no servidor) | `sent`, `ids`, `unknown`, `message` |
| `achar_skills` | `tarefa`*, `limite` (cortado entre 1 e 10, padrão 5) | `itens[]`, `perfil`, `dica`; cliente desconhecido: `itens: []`, `perfil: null` e `aviso` |
| `carregar_skill` | `id`* | instruções (acima de 60000 caracteres, cortadas com `\n[...]`); para skill, pasta e até 40 arquivos; para subagente, `nota`. Para MCP ou plugin: `ligado`, `partes` (só se houver), `comoLigar` (`null` se não está guardado) |
| `ativar_perfil` | `nome`* | `perfil`, `ligados[]`, `guardados` (número), `economia`, `reiniciar`, `comando`, `aviso`; nada muda no disco |

R6. `ids` é lido como no terminal (`resolveTargets`, `targets-and-dependencies.md`): id de item, `pack:<id>`, `combo:<id>`, `pacote:<id>`, id de pack puro e código `SA-`; alvo vazio ou nulo é pulado. Um texto solto vale como lista de um. `unknown` traz `{ target, kind, fromCode }`.
R7. `install_plan` não executa nada. `open_in_app` só manda o pedido: a pessoa confirma na janela.
R8. `open_in_app` liga o agente instalado se estiver parado. Sem agente instalado, `sent` é `false` e a mensagem ensina a instalar.
R9. `ativar_perfil` nunca muda o disco. Simula o perfil na IA do cliente, como `perfil <nome> --simular`, e devolve o que ligaria e guardaria, com o `comando` `specialist-agent perfil <nome>`, que a pessoa roda no terminal. Não existe `confirmado`: a IA não confirma por ela (veja `controller-profiles.md`, R25).
R10. `--compacto`: descrições curtas, esquemas sem descrição de parâmetro, resposta em JSON sem espaços e sem campos vazios, `tip`, `dica` e `securityCheck`.
R11. Idioma: o português vale com `LANG` (ou, sem `LANG`, `LC_ALL`) começando por `pt`, localidade `pt` ou fuso do Brasil; senão inglês. A escolha é feita uma vez, ao criar as ferramentas. Ela só troca os textos do catálogo (nome, resumo, o que faz, como usar, nota, pitch, objetivo e avisos de uso avançado). `tip`, `message`, `mustShowUser`, `howToInstall`, `dica`, `aviso`, `reiniciar` e os erros das ferramentas saem sempre em inglês; os erros de `carregar_skill` e `ativar_perfil` vindos do controlador saem em português.
R12. A IA alvo vem só de `clientInfo.name` no `initialize`: contém `claude-code` vira Claude Code; contém `cursor` vira Cursor; contém `codex` vira Codex. Sem `initialize`, ou com outro nome, o cliente é desconhecido e nenhuma IA é lida nem mudada: `achar_skills` devolve `itens: []` e `aviso` com a lista de clientes atendidos (no modo compacto a lista vazia é podada e sai só o `aviso`); `carregar_skill` e `ativar_perfil` devolvem `error` com a lista. A IA vale para o processo inteiro: um novo `initialize` troca a IA das chamadas seguintes.
R13. Mensagem sem `id` nunca recebe resposta, nem de erro. `notifications/initialized` e `notifications/cancelled` são aceitas em silêncio.
R14. O servidor não valida o `inputSchema`: `minItems`, `maxItems`, `minimum`, `maximum` e `required` só informam a IA. Os únicos limites que o código aplica são os da tabela.
R15. `search_catalog` busca também nos textos em inglês do item (nome, resumo e o que faz).
R16. O hardware é detectado uma vez por processo, na primeira chamada de `get_item`, `check_pc` ou `install_plan`, e fica guardado.
R17. Os avisos de `install_plan` juntam os packs de uso avançado pedidos por nome e os packs de uso avançado que contêm itens do plano.

## Arquivos

- `packages/cli/src/mcp/server.ts:27` — `handleMessage`; `:62` — `runMcp`, leitura das linhas e IA do processo
- `packages/cli/src/mcp/tools.ts:26` — `mcpLang`; `:72` — lista de ferramentas; `:143` — `expandIds`; `:172` — `createTools`
- `packages/cli/src/mcp/controlador.ts:7` — lista das ferramentas do controlador; `:35` — as ferramentas; `:56` — `ativar_perfil`
- `packages/core/src/node/controlador/controlador.ts:401` — `achar`; `:429` — `carregar`
- `packages/cli/src/controlador.ts:29` — clientes atendidos; `:35` — `iaDoCliente`

## Testes

- `packages/cli/test/cli.test.ts` — "conector MCP": initialize, notificação, método desconhecido, busca, plano, pedido e avisos
- `packages/cli/test/controlador.test.ts` — `:40` nome do cliente vira a IA ou `null`; `:55` modo compacto; `:85` cliente desconhecido, troca de IA por `initialize`, achar, carregar e `ativar_perfil` sem mudar a casa falsa (R9, R12)
- `packages/cli/test/flags-e-erros.test.ts` — `ids` com `pacote:`, vazio e nulo, `unknown` com `kind` e `fromCode` (R6)
- `mcpLang`, `-32602`, `-32700` e `-32600` não têm teste: os testes passam `lang: 'en'` fixo.

## Falhas conhecidas

- O `comando` de `ativar_perfil` sai sem `--ia` (`packages/cli/src/mcp/controlador.ts:69`). No terminal, sem `--ia`, o perfil vale no Claude Code quando ele existe (`packages/cli/src/commands/perfil.ts:33`): para um cliente Cursor ou Codex, a prévia é de uma IA e o comando muda outra.
- No núcleo, `aplicarPerfil`, `restaurar`, `achar` e `carregar` ainda têm `ia = 'claude'` como padrão (`packages/core/src/node/controlador/controlador.ts:284`, `:300`, `:401`, `:429`). O conector sempre passa a IA; outro chamador que não passe cai no Claude Code, contra R12.
- `install_plan` não passa `has` nem `hasPrereq` (`packages/cli/src/mcp/tools.ts:222`): os pré-requisitos saem sempre com `found: null`, e no Linux todo item instalado com `brew` vira `manual`, mesmo com o `brew` presente (`packages/core/src/plan.ts:90`, `:248`).
- `search_catalog.total` é o tamanho da página devolvida, não o total de resultados (`packages/cli/src/mcp/tools.ts:186`).
- `open_in_app` diz "not installed" sempre que `sent` é `false` (`packages/cli/src/mcp/tools.ts:254`), também com o agente instalado que não sobe (`:149-151`) ou que recusa mais de 200 ids depois de expandir os packs (`apps/gerenciador/src/agente/servidor.ts:360`).
- `LANG` vence `LC_ALL`, ao contrário do POSIX: `LC_ALL=pt_BR` com `LANG=en_US` dá inglês (`packages/cli/src/mcp/tools.ts:27`).
- A resposta mistura idiomas: textos do catálogo em português com dicas e erros em inglês, e erros do controlador sempre em português (`packages/cli/src/mcp/tools.ts:186`, `packages/core/src/node/controlador/controlador.ts:434`).
- O plugin do Claude Code registra o conector sem `--compacto` (veja `plugin-and-marketplace.md`).
