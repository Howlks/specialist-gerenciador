# Conector MCP

> Estado: pronto · Área: núcleo

## O que faz

`specialist-gerenciador mcp` é um servidor MCP por stdio. A IA busca no catálogo, confere o PC, monta o plano e manda o pedido ao gerenciador.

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

R6. `ids` aceita id de item, `pack:<id>`, `combo:<id>`, id de pack puro e código `SA-`. Um texto solto vale como lista de um.
R7. `install_plan` não executa nada. `open_in_app` só manda o pedido: a pessoa confirma na janela.
R8. `open_in_app` liga o agente instalado se estiver parado. Sem agente instalado, `sent` é `false` e a mensagem ensina a instalar.
R9. `--compacto`: descrições curtas, esquemas sem descrição de parâmetro, resposta em JSON sem espaços e sem campos vazios, `tip` e `securityCheck`.
R10. Idioma: o português vale com `LANG` (ou, sem `LANG`, `LC_ALL`) começando por `pt`, localidade `pt` ou fuso do Brasil; senão inglês. A escolha é feita uma vez, ao criar as ferramentas. Ela só troca os textos do catálogo (nome, resumo, o que faz, como usar, nota, pitch, objetivo e avisos de uso avançado). `tip`, `message`, `mustShowUser`, `howToInstall` e os erros das ferramentas saem sempre em inglês.
R11. Mensagem sem `id` nunca recebe resposta, nem de erro. `notifications/initialized` e `notifications/cancelled` são aceitas em silêncio.
R12. O servidor não valida o `inputSchema`: `minItems`, `maxItems`, `minimum`, `maximum` e `required` só informam a IA. Os únicos limites que o código aplica são os da tabela.
R13. `search_catalog` busca também nos textos em inglês do item (nome, resumo e o que faz).
R14. O hardware é detectado uma vez por processo, na primeira chamada de `get_item`, `check_pc` ou `install_plan`, e fica guardado.
R15. Os avisos de `install_plan` juntam os packs de uso avançado pedidos por nome e os packs de uso avançado que contêm itens do plano.

## Arquivos

- `packages/cli/src/mcp/server.ts:23` — `handleMessage`; `:57` — `runMcp`, leitura das linhas
- `packages/cli/src/mcp/tools.ts:22` — `mcpLang`; `:68` — lista de ferramentas; `:138` — `expandIds`; `:183` — `createTools`

## Testes

- `packages/cli/test/cli.test.ts` — "conector MCP": initialize, notificação, método desconhecido, busca, plano, pedido e avisos
- `packages/cli/test/cli.test.ts` — "conector MCP: modo compacto": `mcp --compacto` aceito, `tools/list` curto, `podar` e o aviso de uso avançado no `install_plan` compacto (R9)
- `mcpLang`, `-32602`, `-32700` e `-32600` não têm teste: os testes passam `lang: 'en'` fixo.

## Falhas conhecidas

- `install_plan` não passa `has` nem `hasPrereq` (`packages/cli/src/mcp/tools.ts:230`): os pré-requisitos saem sempre com `found: null`, e no Linux todo item instalado com `brew` vira `manual`, mesmo com o `brew` presente (`packages/core/src/plan.ts:90`, `:203`).
- `search_catalog.total` é o tamanho da página devolvida, não o total de resultados (`packages/cli/src/mcp/tools.ts:194`).
- `open_in_app` diz "not installed" sempre que `sent` é `false` (`packages/cli/src/mcp/tools.ts:262`), também com o agente instalado que não sobe (`:165`) ou que recusa mais de 200 ids depois de expandir os packs (`apps/gerenciador/src/agente/servidor.ts:317`).
- `LANG` vence `LC_ALL`, ao contrário do POSIX: `LC_ALL=pt_BR` com `LANG=en_US` dá inglês (`packages/cli/src/mcp/tools.ts:23`).
- A resposta mistura idiomas: textos do catálogo em português com dicas e erros em inglês (`packages/cli/src/mcp/tools.ts:194`).
