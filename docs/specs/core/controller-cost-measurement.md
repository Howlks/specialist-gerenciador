# Controlador: medição de custo

> Estado: parcial · Área: núcleo

## O que faz

Estima quantos tokens cada skill, agente, comando, plugin, conector MCP e arquivo de instruções custa em toda conversa. `specialist-agent contexto` mostra a tabela por IA e recomenda onde economizar. É uma estimativa para comparar, não uma medida exata.

## Regras

R1. A conta é `ceil(caracteres / 4)`. Não há tokenizador.
R2. Skill: a linha `- nome: descrição`, com a descrição (mais `when_to_use`) cortada em 1.536 caracteres. Sem `description`, vale a primeira linha do corpo.
R3. Skill com `disable-model-invocation: true` custa 0.
R4. Claude Code: `skillOverrides` `off` e `user-invocable-only` contam como desligada; `name-only` custa só o nome.
R5. Codex: a linha da skill soma o caminho do `SKILL.md`. `[[skills.config]]` com `enabled = false` desliga pelo nome ou pelo caminho.
R6. Agente e comando: a linha de listagem; com `disable-model-invocation: true` custam 0. Instruções contam o texto inteiro de cada arquivo: no Claude Code, o `CLAUDE.md` da pasta da IA e, no projeto, `CLAUDE.md`, `.claude/CLAUDE.md` e `CLAUDE.local.md`; no Cursor, o `AGENTS.md` do projeto.
R7. Regra do Cursor: `alwaysApply` custa corpo mais descrição; com descrição e sem `globs` custa a linha; o resto custa 0.
R8. Plugin: soma das partes (skills, agentes, comandos) mais os conectores MCP do plugin. Parte com `disable-model-invocation: true` fica fora; nas partes, `when_to_use` e `skillOverrides` não entram.
R9. Conector medido: o JSON de nome, descrição e esquema de cada ferramenta.
R10. Conector não medido: estimativa de 10 ferramentas de 150 tokens (cheio) ou de 8 tokens (só nomes), marcada com `~`.
R11. Claude Code com busca de ferramentas ligada conta só os nomes: `mcp__<servidor>__<ferramenta>` mais 1 token por ferramenta. Ligada é `ENABLE_TOOL_SEARCH` ausente, vazio, `true` ou `1`, lido do ambiente e depois do `settings.json` da pasta da IA (o do projeto não é lido). `auto` e qualquer outro valor contam cheio. `alwaysLoad: true` conta cheio.
R12. `contexto --medir` pega os conectores do usuário, ligados ou desligados, e mede todos ao mesmo tempo: liga o processo, faz `initialize` e `tools/list` (até 10 páginas, 20 s para cada um) e mata o processo. Conector remoto sai na lista como erro.
R13. As medidas ficam em `~/.specialist-agent/mcp-medidas.json`, pela impressão digital de comando, argumentos e endereço. Conectores que só mudam no `env` dividem a mesma medida. A configuração e as variáveis de ambiente nunca são gravadas.
R14. Conector remoto (`url`) não é medido. O conector do próprio Specialist Agent não é medido.
R15. A tabela esconde item de custo 0 (menos os da biblioteca) e mostra 12 linhas por IA; `--todos` mostra tudo. Estados: ligado, desligado, biblioteca, projeto, sempre, fixo, outra IA.
R16. Recomendações: conector gerenciável ligado com 300 tokens ou mais e fora do perfil ativo; conector do Specialist Agent sem `--compacto`; `ENABLE_TOOL_SEARCH` desligado. Ordem pela economia; a tela mostra no máximo 8.
R17. Codex: em cada pasta (`CODEX_HOME` e projeto), `AGENTS.override.md` não vazio entra no lugar do `AGENTS.md`. Cada arquivo conta só os primeiros 32.768 caracteres.
R18. Cursor: lista as skills de `~/.claude/skills` e `~/.codex/skills` como "outra IA". `~/.agents/skills` só é gerenciável pelo Cursor quando o Codex não está instalado.

## Arquivos

- `packages/core/src/controlador/tokens.ts:6` — `estimarTokens` e custos
- `packages/core/src/node/controlador/adaptador.ts:91` — `skillsEm`; `:171` — `instrucoesEm`; `:205` — `itemMcp`
- `packages/core/src/node/controlador/claude.ts:58` — busca de ferramentas; `:64` — partes do plugin
- `packages/core/src/node/controlador/codex.ts:12` — `LIMITE_AGENTS`; `:29` — `AGENTS.override.md`
- `packages/core/src/node/controlador/cursor.ts:35` — inventário do Cursor
- `packages/core/src/node/controlador/medir.ts:11` — `medirServidor`; `:64` — `medirTodos`
- `packages/core/src/node/controlador/controlador.ts:155` — `contexto`; `:173` — `recomendacoes`
- `packages/cli/src/commands/contexto.ts:48` — comando

## Testes

- `packages/core/test/controlador-puro.test.ts` — "custo de contexto"
- `packages/core/test/controlador-biblioteca.test.ts` — "contexto e recomendações"
- `packages/core/test/controlador-adaptadores.test.ts` — R3, R4, R5, R7, R8, R10, R11 e o `AGENTS.override.md` de R17; o corte de 32.768 caracteres não tem teste
- `packages/cli/test/controlador.test.ts:118` — tabela, total e recomendações no terminal

## Falhas conhecidas

- `--medir` só mede conectores do usuário. Os de plugin e de projeto ficam na estimativa (`packages/core/src/node/controlador/controlador.ts:426`).
- `--medir` liga também conectores que a pessoa desligou (`enabled = false` no Codex, `disabledMcpServers` no Claude Code) e tenta os remotos só para dar erro (`codex.ts:69`, `packages/core/src/node/controlador/claude.ts:174`, `medir.ts:12`).
- O corte do Codex conta caracteres, mas o comentário fala em 32 KiB: texto com acento passa do limite real em bytes (`codex.ts:11`, `adaptador.ts:178`). Suspeita: o limite do Codex vale para a soma dos arquivos, e o código corta cada um em separado.
- A recomendação de `ENABLE_TOOL_SEARCH` lê só o ambiente; o cálculo lê também `settings.json` (`packages/core/src/node/controlador/controlador.ts:194`, `packages/core/src/node/controlador/claude.ts:59`).
- O aviso "sem --compacto" não cobre o conector que vem pelo plugin (`packages/core/src/node/controlador/controlador.ts:188`).
- Plugin com conector ainda não medido não ganha o `~` na tabela (`packages/cli/src/commands/contexto.ts:38` só olha `estimado`, que o plugin não tem em `packages/core/src/node/controlador/claude.ts:106`).
- Fora da conta: hooks, `.claude/rules`, imports `@` do `CLAUDE.md`, instruções de servidores MCP e o prompt do sistema.
- Suspeita: `stdin.write` sem tratar erro pode gerar `EPIPE` quando o conector morre cedo (`medir.ts:18`).
