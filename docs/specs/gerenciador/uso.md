# Uso

> Estado: parcial · Área: gerenciador

## O que faz

Conta quantas vezes cada skill, comando, agente e conector foi usado, lendo o histórico que o Claude Code guarda no computador. Mostra os mais usados e o que está ligado sem uso, com o custo em tokens de deixar ligado. Nada sai do computador.

## Regras

R1. Fonte: arquivos `.jsonl` em `<pasta do Claude>/projects`, até 4 níveis de pasta. A pasta do Claude é `CLAUDE_CONFIG_DIR` quando definida, senão `~/.claude`.
R2. Leitura incremental: só os bytes novos de cada arquivo, em blocos de 4 MB. Arquivo que encolheu é lido do zero.
R3. Eventos contados: `skill:<nome>` (ferramenta `Skill`), `agent:<tipo>` (ferramentas `Task` e `Agent`), `mcp:<servidor>` (ferramentas `mcp__…`), `plugin:<nome>` (conector de plugin, `mcp__plugin_<nome>_…`) e `cmd:<nome>` (`<command-name>` numa mensagem do usuário).
R4. O dia de cada evento é o dia local.
R5. O índice fica em `~/.specialist-agent/usage.json`, por arquivo e por dia. Dias com mais de 400 dias são apagados.
R6. A leitura roda numa thread separada e manda o progresso (`feito/total`) no máximo a cada 250 ms, mais o último.
R7. O resultado traz três janelas: 7, 30 e 90 dias. Cada uma tem contagem por chave, total por dia e número de arquivos do índice. O último dia de uso de cada chave olha o índice todo, não só a janela.
R8. Lê ao ligar o agente, ao abrir a tela Uso sem dados carregados e quando a pessoa clica em "Atualizar". Leitura sem resposta (a thread lançou, ou a chamada falhou ou voltou vazia) mantém os dados que a tela já tinha e solta o botão; sem dados, a tela mostra "Não deu para ler o histórico do Claude Code" no lugar de "lendo". O agente avisa o fim da leitura sem resultado num último progresso com `erro`, para a leitura que a janela não pediu (a do início) também soltar o botão, mesmo depois de a thread ter mandado progresso.
R9. Uso de um plugin: soma das skills, comandos e agentes do inventário dele, mais chaves com o prefixo `<nome>:` e `plugin:<nome>`. Plugin `mod` ou sem inventário não tem uso.
R10. Uso de skill solta: `skill:<pasta>` mais `cmd:<pasta>`. Conector: `mcp:<nome>`. Pasta, programa e marcado não têm uso.
R11. "Sem uso" só lista o que pesa no contexto: plugin com skills, agentes ou conectores, skill solta e conector, ligados e com liga/desliga.
R12. A tela mostra: totais (skills e comandos, conectores, agentes, sem uso), gráfico por dia, os 12 mais usados, a lista sem uso e os 8 agentes mais usados.
R13. A lista sem uso mostra os tokens de cada item (do `claude plugin details` para plugin, da estimativa para skill solta) e a soma.
R14. "Desativar todos" aparece com 2 ou mais itens sem uso e desliga um a um, sem modal, os sem uso do período escolhido na tela. Como o liga/desliga de um item, pula o que tem tarefa ativa ou está pendente e marca os outros como pendentes antes de pedir: um segundo clique não pede de novo. Pedido sem tarefa (ou que falhou) solta o item.
R15. Na tela Instalados, a coluna de usos segue o período escolhido aqui. Na gaveta, o número é sempre de 30 dias.
R16. Com 3 ou mais itens sem uso em 30 dias, Instalados mostra uma dica que leva para esta tela.

## Arquivos

- `apps/gerenciador/src/agente/usage.ts:31` — quais eventos contam
- `apps/gerenciador/src/agente/usage.ts:125` — leitura incremental
- `apps/gerenciador/src/agente/usage.ts:160` — totais por janela
- `apps/gerenciador/src/agente/workers/usage-worker.ts:5` — thread e janelas
- `apps/gerenciador/src/agente/controller.ts:192` — `refreshUsage`
- `apps/gerenciador/src/interface/src/state/events.ts:33` — progresso com `erro` (R8)
- `apps/gerenciador/src/agente/env.ts:41` — pasta do Claude e `projectsDir`
- `apps/gerenciador/src/interface/src/state/derived.ts:53` — uso por coisa e regra do "sem uso"
- `apps/gerenciador/src/interface/src/features/usage/UsageScreen.tsx:43` — a tela
- `apps/gerenciador/src/interface/src/features/usage/IdleList.tsx:16` — lista sem uso
- `apps/gerenciador/src/interface/src/state/actions.ts:170` — "Desativar todos" (R14)

## Testes

- `apps/gerenciador/tests/agente/core.test.ts:79` — eventos lidos do histórico (R3, R4).
- `apps/gerenciador/tests/agente/core.test.ts:91` — índice incremental e janelas de 30 e 90 dias (R1, R2, R7).
- `apps/gerenciador/tests/agente/meu-pc.test.ts` e `apps/gerenciador/tests/interface/meu-pc.test.tsx` — thread que lança e chamada sem resposta mostram o erro; thread que cai depois de mandar progresso não prende o botão em "Lendo" (R8).
- R9 e R10 não têm teste: as linhas 110-114 do mesmo arquivo testam `usageForEntry`, que a tela não usa.
- `apps/gerenciador/tests/interface/uso-e-transcripts.test.tsx` — "Desativar todos" no período da tela, sem item ocupado nem pedido repetido (R14).
- O resto da tela não tem teste.

## Falhas conhecidas

- Plugin que não foi aberto na gaveta aparece sem tokens e fica fora da soma: os tokens dele só chegam por `loadDetails`, chamado ao abrir a gaveta, e só skill tem estimativa. `apps/gerenciador/src/interface/src/features/usage/IdleList.tsx:23`, `apps/gerenciador/src/interface/src/state/actions.ts:111`, `apps/gerenciador/src/agente/scanner.ts:95`
- A regra de uso por coisa existe em duas cópias que já divergem: `usageForEntry` dá `{ uses: 0 }` para pasta, programa e marcado; `usageOf` dá `null`. Só a cópia sem uso em produção tem teste. `apps/gerenciador/src/agente/usage.ts:183`, `apps/gerenciador/src/interface/src/state/derived.ts:53`
- Nada impede duas leituras ao mesmo tempo: a do início e um clique em "Atualizar" podem rodar dois workers que gravam o mesmo `usage.json`. `apps/gerenciador/src/agente/controller.ts:192`
- O registro de um transcript apagado nunca sai do índice, e o número de arquivos conta esses registros. `apps/gerenciador/src/agente/usage.ts:149`, `apps/gerenciador/src/agente/usage.ts:176`
- Caractere UTF-8 de vários bytes cortado na divisa de um bloco de 4 MB vira caractere de substituição. Se cair no resto da última linha, o offset gravado sai errado. `apps/gerenciador/src/agente/usage.ts:105`, `apps/gerenciador/src/agente/usage.ts:117`
- Plugin com `_` no nome é contado com o nome cortado no primeiro `_`. `apps/gerenciador/src/agente/usage.ts:39`
- Só lê o histórico do Claude Code. Cursor, Codex e outras IAs não contam.
- Os tokens são estimativa: `claude plugin details` para plugin e descrição/4 + 20 para skill. Conector não tem número.
- Hooks, regras e instruções (`CLAUDE.md`) não entram na conta do que pesa.
