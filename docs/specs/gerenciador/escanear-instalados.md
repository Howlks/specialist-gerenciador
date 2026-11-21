# Escanear o que está instalado

> Estado: pronto · Área: gerenciador

## O que faz

O agente lê o computador e monta a lista de coisas instaladas. Cada coisa é ligada a um item do catálogo quando não há dúvida. A lista alimenta todas as telas.

## Regras

R1. Fontes, nesta ordem: plugins, skills soltas, conectores MCP, pastas da pasta base, programas e itens marcados como "já tenho".
R2. Plugins: `claude plugin list --json` (limite de 45 s). Sem o comando `claude`, lê `~/.claude/plugins/installed_plugins.json` e `enabledPlugins` do `settings.json`. O resultado diz se o `claude` existe (`claudeCli`).
R3. Skills: pastas com `SKILL.md` em `~/.claude/skills` (ligadas) e em `~/.specialist-agent/disabled/skills` (desligadas). Pasta que é plugin (`.claude-plugin/plugin.json`) fica fora.
R4. Conectores: `mcpServers` de `~/.claude.json` (ligados) e `~/.specialist-agent/disabled/mcp.json` (desligados). Só o escopo do usuário.
R5. Pastas: cada subpasta da pasta base (`~/SpecialistAgent` por padrão), com o commit e o remoto lidos dos arquivos do git.
R6. Programas: comando no PATH (`detect.cmd`), caminho de `detect.paths` do sistema, e pacotes de `npm ls -g --depth=0 --json` (limite de 30 s).
R7. "Já tenho": itens de `~/.specialist-agent/registry.json` que nenhuma outra fonte achou.
R8. Chave de cada coisa: `plugin:<id>`, `skill:<pasta>`, `mcp:<nome>`, `folder:<pasta>`, `program:<itemId>`, `manual:<itemId>`.
R9. A ligação ao catálogo só vale com resposta única. Um plugin com outro marketplace é aceito pelo nome, se o nome for único. Em dúvida, a coisa fica sem `itemId`.
R10. Um mesmo item não vira programa se já apareceu por outra fonte.
R11. Permissões por coisa (`can`): plugin liga, atualiza e remove (o `builtin` não atualiza nem remove; `skills-dir` não atualiza); skill liga, remove e atualiza se tem remoto; MCP liga e remove; pasta remove e atualiza se tem remoto ou é `pip`; programa atualiza se for `one` ou npm e remove só se for npm; manual só remove.
R12. Skill solta traz uma estimativa de tokens: tamanho da descrição dividido por 4, mais 20.
R13. O plugin traz o inventário: skills, comandos, agentes e conectores de dentro dele.
R14. Conector com `@latest` no comando ou com URL é "sempre atual".
R15. Escaneia ao ligar, a pedido (`scan`), depois de cada tarefa, depois de `mark` e quando chega catálogo novo. Cada leitura manda o evento `state`.
R16. `mark` grava ou tira o item do `registry.json` (`via: mark`). Instalação com resultado `ok` grava com `via: app`.

## Arquivos

- `apps/gerenciador/src/agente/scanner.ts:42` — as seis fontes e a lista final
- `apps/gerenciador/src/agente/claude.ts:113` — plugins, skills e conectores no Claude Code
- `apps/gerenciador/src/agente/catalog.ts:119` — índices de ligação ao catálogo
- `apps/gerenciador/src/agente/files.ts` — leitura de git e de frontmatter sem rodar comando
- `apps/gerenciador/src/agente/store.ts:29` — registro do "já tenho"
- `apps/gerenciador/src/agente/controller.ts:95` — `rescan`

## Testes

- `apps/gerenciador/tests/agente/core.test.ts` — reconhecimento por catálogo; scanner com plugins, skills, conectores, pastas e marcados.

## Falhas conhecidas

- Só enxerga o Claude Code. Cursor, Codex e outras IAs ficam fora (o controlador de contexto do núcleo já os lê).
- Conectores de projeto (`.mcp.json`) e de plugin não aparecem como entrada própria.
- `CLAUDE_CONFIG_DIR` é respeitado, mas `CODEX_HOME` e afins não se aplicam aqui.
