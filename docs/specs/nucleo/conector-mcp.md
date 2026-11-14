# Conector MCP

> Estado: pronto · Área: núcleo

## O que faz

`specialist-agent mcp` é um servidor MCP por stdio. A IA busca no catálogo, confere o PC, monta o plano e manda o pedido ao gerenciador. As ferramentas do controlador de contexto acham e carregam itens guardados.

## Regras

R1. Transporte: JSON-RPC por stdin e stdout, uma mensagem por linha. Só stdio; não há servidor remoto (HTTP).
R2. Protocolos aceitos: `2025-06-18`, `2025-03-26`, `2024-11-05`. Outro pedido recebe `2025-06-18`.
R3. Só a capacidade `tools`. Métodos: `initialize`, `ping`, `tools/list`, `tools/call`. Outro método: erro `-32601`.
R4. Linha que não é JSON: erro `-32700`. JSON que não é objeto: erro `-32600`. O conector não cai.
R5. Ferramenta que lança erro devolve texto `Error: ...` com `isError: true`.

| Ferramenta | Parâmetros | Devolve |
|---|---|---|
| `search_catalog` | `query`*, `kind`, `limit` (1 a 30, padrão 10) | `total`, `items[]` (id, name, kind, summary, stars, official, security, worksIn, advancedUse), `tip` |
| `get_item` | `id`* | cartão, repo, whatItDoes, howToUse, note, advancedWarning, advancedPacks, level, runsOnThisPC, license, lastChange, securityCheck, packs |
| `list_packs` | `theme` | `themes`, `packs[]` com itens e avisos de uso avançado |
| `check_pc` | nenhum | sistema, placa, VRAM, RAM, contagem ok, no limite, não roda, desconhecido |
| `install_plan` | `ids[]`* (1 a 40) | sistema, `advancedUse`, pasta, `unknown`, pré-requisitos, itens com passos, `howToInstall` |
| `open_in_app` | `ids[]`* (1 a 40) | `sent`, `ids`, `unknown`, `message` |
| `achar_skills` | `tarefa`*, `limite` (1 a 10, padrão 5) | `itens[]`, `perfil`, `dica` |
| `carregar_skill` | `id`* | instruções (até 60 mil caracteres), pasta e até 40 arquivos; para MCP ou plugin: `ligado`, `partes`, `comoLigar` |
| `ativar_perfil` | `nome`* | `perfil`, `ligados[]`, `guardados` (número), `economia`, `erros`, `reiniciar`, `voltar` |

R6. `ids` aceita id de item, `pack:<id>`, `combo:<id>`, id de pack puro e código `SA-`. Um texto solto vale como lista de um.
R7. `install_plan` não executa nada. `open_in_app` só manda o pedido: a pessoa confirma na janela.
R8. `open_in_app` liga o agente instalado se estiver parado. Sem agente instalado, `sent` é `false` e a mensagem ensina a instalar.
R9. `ativar_perfil` muda o disco na hora (veja `controlador-perfis.md`).
R10. `--compacto`: descrições curtas, esquemas sem descrição de parâmetro, resposta em JSON sem espaços e sem campos vazios, `tip`, `dica` e `securityCheck`.
R11. Idioma dos textos: português com `LANG`/`LC_ALL` em `pt`, localidade `pt` ou fuso do Brasil; senão inglês.
R12. A IA alvo vem de `clientInfo.name` no `initialize`: contém `cursor` vira Cursor; contém `codex` vira Codex; qualquer outro vira Claude Code.

## Arquivos

- `packages/cli/src/mcp/server.ts:27` — `handleMessage`
- `packages/cli/src/mcp/tools.ts:72` — lista de ferramentas; `:192` — `createTools`
- `packages/cli/src/mcp/controlador.ts:6` — ferramentas do controlador
- `packages/cli/src/controlador.ts:29` — `iaDoCliente`

## Testes

- `packages/cli/test/cli.test.ts` — "conector MCP"
- `packages/cli/test/controlador.test.ts` — modo compacto; achar, carregar e ativar perfil

## Falhas conhecidas

- Cliente MCP desconhecido (qualquer um que não seja Cursor ou Codex) é tratado como Claude Code: `ativar_perfil` mexeria em `~/.claude` (`packages/cli/src/controlador.ts:33`).
- `ativar_perfil` move arquivos e edita configurações sem confirmação humana (`packages/cli/src/mcp/controlador.ts:51`).
- `install_plan` não passa `has` nem `hasPrereq`: os pré-requisitos saem sempre com `found: null` (`packages/cli/src/mcp/tools.ts:242`).
- `search_catalog.total` é o tamanho da página devolvida, não o total de resultados (`packages/cli/src/mcp/tools.ts:206`).
- O plugin do Claude Code registra o conector sem `--compacto` (veja `plugin-e-marketplace.md`).
