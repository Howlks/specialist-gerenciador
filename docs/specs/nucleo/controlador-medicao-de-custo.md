# Controlador: medição de custo

> Estado: parcial · Área: núcleo

## O que faz

Estima quantos tokens cada skill, agente, comando, plugin, conector MCP e arquivo de instruções custa em toda conversa. `specialist-agent contexto` mostra a tabela por IA e recomenda onde economizar. É uma estimativa para comparar, não uma medida exata.

## Regras

R1. A conta é `ceil(caracteres / 4)`. Não há tokenizador.
R2. Skill: a linha `- nome: descrição`, com a descrição (mais `when_to_use`) cortada em 1.536 caracteres.
R3. Skill com `disable-model-invocation: true` custa 0.
R4. Claude Code: `skillOverrides` `off` e `user-invocable-only` contam como desligada; `name-only` custa só o nome.
R5. Codex: a linha da skill soma o caminho do `SKILL.md`. `[[skills.config]]` com `enabled = false` desliga pelo nome ou pelo caminho.
R6. Agente e comando: a linha de listagem. `CLAUDE.md` e `AGENTS.md`: o texto inteiro (o Codex corta em 32 KiB).
R7. Regra do Cursor: `alwaysApply` custa corpo mais descrição; com descrição e sem `globs` custa a linha; o resto custa 0.
R8. Plugin: soma das partes (skills, agentes, comandos) mais os conectores MCP do plugin.
R9. Conector medido: o JSON de nome, descrição e esquema de cada ferramenta.
R10. Conector não medido: estimativa de 10 ferramentas de 150 tokens (cheio) ou de 8 tokens (só nomes), marcada com `~`.
R11. Claude Code com busca de ferramentas ligada conta só os nomes `mcp__<servidor>__<ferramenta>`. Ligada é `ENABLE_TOOL_SEARCH` ausente, vazio, `true` ou `1`, lido do ambiente e depois de `settings.json`. `alwaysLoad: true` conta cheio.
R12. `contexto --medir` liga cada conector stdio do usuário, faz `initialize` e `tools/list` (até 10 páginas, 20 s) e mata o processo.
R13. As medidas ficam em `~/.specialist-agent/mcp-medidas.json`, pela impressão digital de comando, argumentos e endereço. A configuração e as variáveis de ambiente nunca são gravadas.
R14. Conector remoto (`url`) não é medido. O conector do próprio Specialist Agent não é medido.
R15. A tabela mostra 12 linhas por IA; `--todos` mostra tudo. Estados: ligado, desligado, biblioteca, projeto, sempre, fixo, outra IA.
R16. Recomendações: conector gerenciável ligado com 300 tokens ou mais e fora do perfil ativo; conector do Specialist Agent sem `--compacto`; `ENABLE_TOOL_SEARCH` desligado.

## Arquivos

- `packages/core/src/controlador/tokens.ts:6` — `estimarTokens` e custos
- `packages/core/src/node/controlador/adaptador.ts:85` — `skillsEm`; `:199` — `itemMcp`
- `packages/core/src/node/controlador/medir.ts:11` — `medirServidor`
- `packages/core/src/node/controlador/controlador.ts:155` — `contexto`; `:173` — `recomendacoes`
- `packages/cli/src/commands/contexto.ts:48` — comando

## Testes

- `packages/core/test/controlador-puro.test.ts` — "custo de contexto"
- `packages/core/test/controlador-biblioteca.test.ts` — "contexto e recomendações"

## Falhas conhecidas

- `--medir` só mede conectores do usuário. Os de plugin e de projeto ficam na estimativa (`packages/core/src/node/controlador/controlador.ts:426`).
- A recomendação de `ENABLE_TOOL_SEARCH` lê só o ambiente; o cálculo lê também `settings.json` (`controlador.ts:191`, `claude.ts:58`).
- O aviso "sem --compacto" não cobre o conector que vem pelo plugin (`controlador.ts:187`).
- Fora da conta: hooks, `.claude/rules`, imports `@` do `CLAUDE.md`, instruções de servidores MCP e o prompt do sistema.
- Suspeita: `stdin.write` sem tratar erro pode gerar `EPIPE` quando o conector morre cedo (`medir.ts:18`).
