# Escanear o que está instalado

> Estado: pronto · Área: gerenciador

## O que faz

O agente lê o computador e monta a lista de coisas instaladas. Cada coisa é ligada a um item do catálogo quando não há dúvida. A lista alimenta todas as telas.

## Regras

R1. Fontes, nesta ordem: plugins, skills soltas, conectores MCP, pastas da pasta base, programas e itens marcados como "já tenho".
R2. Plugins: `claude plugin list --json` (limite de 45 s). Se a saída não é uma lista (sem `claude`, comando com erro ou JSON inválido), lê `~/.claude/plugins/installed_plugins.json` e `enabledPlugins` do `settings.json`. `claudeCli` é `true` sempre que o comando existe, mesmo quando ele falhou.
R3. Skills: pastas com `SKILL.md` em `~/.claude/skills` (ligadas) e em `~/.specialist-agent/disabled/skills` (desligadas). Pasta que é plugin (`.claude-plugin/plugin.json`) fica fora.
R4. Conectores: `mcpServers` de `~/.claude.json` (ligados) e `~/.specialist-agent/disabled/mcp.json` (desligados). Só o escopo do usuário. Um desligado com o mesmo nome de um ligado é ignorado.
R5. Pastas: cada subpasta da pasta base (`~/SpecialistAgent` por padrão), com o commit e o remoto lidos dos arquivos do git e `venv` = existe `.venv` dentro dela. Só a pasta ligada a um item do catálogo pode ser removida ou atualizada. Em skills e pastas, a lista ignora nomes que começam com `.` e segue links simbólicos para pastas.
R6. Programas: comando no PATH (`detect.cmd`), caminho de `detect.paths` do sistema (aceita `~`, `%VAR%` e `$VAR`), e pacotes de `npm ls -g --depth=0 --json` (limite de 30 s). O `npm ls` só roda se o catálogo tem item instalado por `npm -g` e o `npm` existe. Saída inválida do npm vira nenhum programa.
R7. "Já tenho": itens de `~/.specialist-agent/registry.json` que nenhuma outra fonte achou. Item que não existe no catálogo atual não aparece.
R8. Chave de cada coisa: `plugin:<id>`, `skill:<pasta>`, `mcp:<nome>`, `folder:<pasta>`, `program:<itemId>`, `manual:<itemId>`.
R9. A ligação ao catálogo só vale com resposta única. Um plugin com outro marketplace é aceito pelo nome, se o nome for único. Skill liga pelo nome da skill e, sem ele, pelo repositório git. Pasta liga pelo nome do diretório (sem maiúsculas) e, sem ele, pelo repositório git. Em dúvida, a coisa fica sem `itemId`.
R10. Um mesmo item não vira programa se já apareceu por outra fonte.
R11. Permissões por coisa (`can`): plugin liga, atualiza e remove (o `builtin` não atualiza nem remove; `skills-dir` não atualiza); skill liga, remove e atualiza se tem remoto; MCP liga e remove; pasta ligada a um item do catálogo remove e atualiza se tem remoto ou é `pip` (as outras não removem nem atualizam); programa atualiza se for `one` ou npm e sempre remove (veja `instalar-atualizar-ligar-remover.md`, R14); manual só remove. `can.open`: plugin com `installPath`, skill e pasta sempre, programa com `path`; MCP e manual nunca.
R12. Skill solta traz uma estimativa de tokens: tamanho da descrição dividido por 4, mais 20.
R13. O plugin traz o inventário: skills, comandos, agentes e conectores de dentro dele. O commit (`gitCommitSha`) vem de `installed_plugins.json`, casado pelo escopo. O remoto vem de `known_marketplaces.json`.
R14. Conector com `@latest` no comando ou com URL é "sempre atual". Com `@latest`, `version` é `'latest'`. `transport` é o `type` da configuração, ou `http` com URL, ou `stdio`.
R15. Escaneia ao ligar, a pedido (`scan`), depois de cada tarefa, depois de `mark` e quando chega catálogo novo. Cada leitura manda o evento `state`. Trocar a pasta base nos ajustes também reescaneia, na hora.
R16. `mark` grava ou tira o item do `registry.json` (`via: mark`) e recusa id fora do catálogo. Instalação com resultado `ok` grava com `via: app`. Remover qualquer coisa também tira o item do `registry.json` (passo `forget`).
R17. Plugin do marketplace `skills-dir` vira `kind: 'skill'`. Dois plugins ligados ao mesmo item recebem o nome `Item · nome`.

## Arquivos

- `apps/gerenciador/src/agente/scanner.ts:180` — as seis fontes e a lista final
- `apps/gerenciador/src/agente/claude.ts:114` — plugins, skills e conectores no Claude Code
- `apps/gerenciador/src/agente/catalog.ts:119` — índices de ligação ao catálogo
- `apps/gerenciador/src/agente/files.ts` — leitura de git e de frontmatter sem rodar comando
- `apps/gerenciador/src/agente/store.ts:61` — registro do "já tenho"
- `apps/gerenciador/src/agente/ops.ts:149` — passo `forget` ao remover
- `apps/gerenciador/src/agente/rpc.ts:219` e `:238` — `settings` e `mark`
- `apps/gerenciador/src/agente/controller.ts:102` — `rescan`

## Testes

- `apps/gerenciador/tests/agente/core.test.ts` — reconhecimento por catálogo; scanner com plugins, skills, conectores, pastas e marcados.
- `apps/gerenciador/tests/agente/pasta-base-e-remocao.test.ts` — trocar a pasta base reescaneia (R15); pasta da base fora do catálogo, até repositório com remoto, não pode ser removida nem atualizada (R5, R11).

## Falhas conhecidas

- Só enxerga o Claude Code. Cursor, Codex e outras IAs ficam fora (o controlador de contexto do núcleo já os lê).
- Conectores de projeto (`.mcp.json`) e de plugin não aparecem como entrada própria.
- `CLAUDE_CONFIG_DIR` é respeitado, mas `CODEX_HOME` e afins não se aplicam aqui.
