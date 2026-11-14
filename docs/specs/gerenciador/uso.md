# Uso

> Estado: pronto · Área: gerenciador

## O que faz

Conta quantas vezes cada skill, comando, agente e conector foi usado, lendo o histórico que o Claude Code guarda no computador. Mostra os mais usados e o que está ligado sem uso, com o custo em tokens de deixar ligado. Nada sai do computador.

## Regras

R1. Fonte: arquivos `.jsonl` em `~/.claude/projects`, até 4 níveis de pasta.
R2. Leitura incremental: só os bytes novos de cada arquivo, em blocos de 4 MB. Arquivo que encolheu é lido do zero.
R3. Eventos contados: `skill:<nome>` (ferramenta `Skill`), `agent:<tipo>` (ferramentas `Task` e `Agent`), `mcp:<servidor>` (ferramentas `mcp__…`), `plugin:<nome>` (conector de plugin, `mcp__plugin_<nome>_…`) e `cmd:<nome>` (`<command-name>` numa mensagem do usuário).
R4. O dia de cada evento é o dia local.
R5. O índice fica em `~/.specialist-agent/usage.json`, por arquivo e por dia. Dias com mais de 400 dias são apagados.
R6. A leitura roda numa thread separada e manda o progresso (`feito/total`) no máximo a cada 250 ms.
R7. O resultado traz três janelas: 7, 30 e 90 dias. Cada uma tem contagem por chave, último dia de uso, total por dia e número de arquivos.
R8. Lê ao ligar o agente e quando a pessoa clica em "Atualizar".
R9. Uso de um plugin: soma das skills, comandos e agentes do inventário dele, mais chaves com o prefixo `<nome>:` e `plugin:<nome>`. Plugin `mod` ou sem inventário não tem uso.
R10. Uso de skill solta: `skill:<pasta>` mais `cmd:<pasta>`. Conector: `mcp:<nome>`. Pasta, programa e marcado não têm uso.
R11. "Sem uso" só lista o que pesa no contexto: plugin com skills, agentes ou conectores, skill solta e conector, ligados e com liga/desliga.
R12. A tela mostra: totais (skills e comandos, conectores, agentes, sem uso), gráfico por dia, os 12 mais usados, a lista sem uso e os 8 agentes mais usados.
R13. A lista sem uso mostra os tokens de cada item (do `claude plugin details` ou da estimativa) e a soma.
R14. "Desativar todos" aparece com 2 ou mais itens sem uso e desliga um a um, sem modal.
R15. Na tela Instalados, a coluna de usos segue o período escolhido aqui. Na gaveta, o número é sempre de 30 dias.
R16. Com 3 ou mais itens sem uso em 30 dias, Instalados mostra uma dica que leva para esta tela.

## Arquivos

- `apps/gerenciador/src/agente/usage.ts:31` — quais eventos contam
- `apps/gerenciador/src/agente/usage.ts:125` — leitura incremental
- `apps/gerenciador/src/agente/usage.ts:160` — totais por janela
- `apps/gerenciador/src/agente/workers/usage-worker.ts:5` — thread e janelas
- `apps/gerenciador/src/agente/controller.ts:144` — `refreshUsage`
- `apps/gerenciador/src/interface/src/state/derived.ts:53` — uso por coisa e regra do "sem uso"
- `apps/gerenciador/src/interface/src/features/usage/UsageScreen.tsx:43` — a tela
- `apps/gerenciador/src/interface/src/features/usage/IdleList.tsx:16` — lista sem uso

## Testes

- `apps/gerenciador/tests/agente/core.test.ts` — eventos lidos do histórico; índice incremental ligado ao item.
- A tela não tem teste.

## Falhas conhecidas

- "Desativar todos" usa sempre os ociosos de 30 dias, mesmo com a tela em 7 ou 90. O número no botão é o do período da tela. `apps/gerenciador/src/interface/src/state/actions.ts:127`
- Só lê o histórico do Claude Code. Cursor, Codex e outras IAs não contam.
- Os tokens são estimativa: `claude plugin details` para plugin e descrição/4 + 20 para skill. Conector não tem número.
- Hooks, regras e instruções (`CLAUDE.md`) não entram na conta do que pesa.
