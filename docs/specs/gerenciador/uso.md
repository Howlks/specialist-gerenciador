# Uso

> Estado: parcial · Área: gerenciador

## O que faz

Conta quantas vezes cada skill, comando, agente e conector foi usado, lendo o histórico que o Claude Code guarda no computador. Mostra os mais usados e o que está ligado sem uso, com o custo em tokens de deixar ligado. Nada sai do computador.

## Regras

R1. Fonte: arquivos `.jsonl` em `<pasta do Claude>/projects`, até 4 níveis de pasta. A pasta do Claude é `CLAUDE_CONFIG_DIR` quando definida, senão `~/.claude`.
R2. Leitura incremental: só os bytes novos de cada arquivo, em blocos de 4 MB. Arquivo que encolheu é lido do zero. As linhas são cortadas nos bytes: caractere de vários bytes na divisa de dois blocos chega inteiro, e o offset gravado é o começo da última linha sem fim.
R3. Eventos contados: `skill:<nome>` (ferramenta `Skill`), `agent:<tipo>` (ferramentas `Task` e `Agent`), `mcp:<servidor>` (ferramentas `mcp__…`), `plugin:<plugin>_<servidor>` (conector de plugin, `mcp__plugin_<plugin>_<servidor>__…`: tudo o que vem depois de `plugin_`, com `_` nos nomes) e `cmd:<nome>` (`<command-name>` numa mensagem do usuário).
R4. O dia de cada evento é o dia local.
R5. O índice fica em `~/.specialist-agent/usage.json`, por arquivo e por dia. Dias com mais de 400 dias são apagados. O registro de um transcript apagado fica enquanto tem dias de uso, para o uso não sumir quando o Claude Code apaga os históricos antigos; sem nenhum dia, sai do índice e deixa de contar como arquivo.
R6. A leitura roda numa thread separada e manda o progresso (`feito/total`) no máximo a cada 250 ms, mais o último.
R7. O resultado traz três janelas: 7, 30 e 90 dias. Cada uma tem contagem por chave, total por dia e número de arquivos do índice. O último dia de uso de cada chave olha o índice todo, não só a janela.
R8. Lê ao ligar o agente, ao abrir a tela Uso sem dados carregados e quando a pessoa clica em "Atualizar". Pedido de leitura no meio de outra espera a mesma thread: nunca rodam duas ao mesmo tempo. Leitura sem resposta (a thread lançou, ou a chamada falhou ou voltou vazia) mantém os dados que a tela já tinha e solta o botão; sem dados, a tela mostra "Não deu para ler o histórico do Claude Code" no lugar de "lendo". O agente avisa o fim da leitura sem resultado num último progresso com `erro`, para a leitura que a janela não pediu (a do início) também soltar o botão, mesmo depois de a thread ter mandado progresso.
R9. Uso de um plugin: soma das skills, comandos e agentes do inventário dele, mais chaves com o prefixo `<nome>:`, `plugin:<nome>_<servidor>` de cada conector do inventário (fora letra, número, `_` e `-`, vira `_`) e `plugin:<nome>` (a chave do índice antigo). Sem conector no inventário, toda chave que começa com `plugin:<nome>_` conta, para um plugin em uso não entrar na lista sem uso. Plugin `mod` ou sem inventário não tem uso.
R10. Uso de skill solta: `skill:<pasta>` mais `cmd:<pasta>`. Conector: `mcp:<nome>`. Pasta, programa e marcado não têm uso.
R11. "Sem uso" só lista o que pesa no contexto: plugin com skills, agentes ou conectores, skill solta e conector, ligados e com liga/desliga.
R12. A tela mostra: totais (skills e comandos, conectores, agentes, sem uso), gráfico por dia, os 12 mais usados, a lista sem uso e os 8 agentes mais usados.
R13. A lista sem uso mostra os tokens de cada item (do `claude plugin details` para plugin, da estimativa para skill solta) e a soma. Ao abrir a lista, os tokens dos plugins que ainda não têm número são buscados um de cada vez, sem esperar a gaveta. Item sem número diz "sem estimativa" e fica fora da soma, e a nota diz quantos ficaram fora.
R14. "Desativar todos" aparece com 2 ou mais itens sem uso e desliga um a um, sem modal, os sem uso do período escolhido na tela. Como o liga/desliga de um item, pula o que tem tarefa ativa ou está pendente e marca os outros como pendentes antes de pedir: um segundo clique não pede de novo. Pedido sem tarefa (ou que falhou) solta o item.
R15. Na tela Instalados, a coluna de usos segue o período escolhido aqui. Na gaveta, o número é sempre de 30 dias.
R16. Com 3 ou mais itens sem uso em 30 dias, Instalados mostra uma dica que leva para esta tela.
R17. Os conectores do inventário de um plugin vêm do `.mcp.json` da pasta dele, com ou sem a chave `mcpServers` (sem a chave, valem as do topo com `command`, `url` ou `type`), mais o `mcpServers` do `plugin.json` e o da entrada do plugin no marketplace local (o plugin com `strict: false`). Esse `mcpServers` pode ser objeto, caminho para um arquivo no formato do `.mcp.json` ou lista dos dois. O caminho é relativo à pasta do plugin (aceita `${CLAUDE_PLUGIN_ROOT}`); absoluto ou para fora dela não é lido.

## Arquivos

- `apps/gerenciador/src/agente/usage.ts:31` — quais eventos contam
- `apps/gerenciador/src/agente/usage.ts:95` — leitura de um arquivo em blocos; `:126` — leitura incremental
- `apps/gerenciador/src/agente/usage.ts:164` — totais por janela
- `apps/gerenciador/src/agente/workers/usage-worker.ts:5` — thread e janelas
- `apps/gerenciador/src/agente/controller.ts:207` — `refreshUsage`, uma leitura por vez
- `apps/gerenciador/src/interface/src/state/events.ts:33` — progresso com `erro` (R8)
- `apps/gerenciador/src/agente/env.ts:41` — pasta do Claude e `projectsDir`
- `apps/gerenciador/src/interface/src/state/derived.ts:53` — uso por coisa (a única cópia da regra) e regra do "sem uso"
- `packages/core/src/node/controlador/conectores-de-plugin.ts:28` — conectores de um plugin (R17), a mesma leitura do custo do plugin no núcleo; `apps/gerenciador/src/agente/claude.ts:154` — inventário do plugin, com a entrada do marketplace
- `apps/gerenciador/src/interface/src/features/usage/UsageScreen.tsx:43` — a tela
- `apps/gerenciador/src/interface/src/features/usage/IdleList.tsx:17` — lista sem uso
- `apps/gerenciador/src/interface/src/state/actions.ts:170` — "Desativar todos" (R14); `:253` — `loadTokens` (R13)

## Testes

- `apps/gerenciador/tests/agente/core.test.ts:144` — eventos lidos do histórico (R3, R4).
- `apps/gerenciador/tests/agente/core.test.ts:156` — índice incremental e janelas de 30 e 90 dias (R1, R2, R7).
- `apps/gerenciador/tests/agente/meu-pc.test.ts` e `apps/gerenciador/tests/interface/meu-pc.test.tsx` — thread que lança e chamada sem resposta mostram o erro; thread que cai depois de mandar progresso não prende o botão em "Lendo" (R8).
- `apps/gerenciador/tests/agente/uso-e-transcripts.test.ts` — caractere de vários bytes na divisa de um bloco e offset da linha sem fim (R2); transcript apagado sai do índice quando não tem mais dias (R5); leituras pedidas ao mesmo tempo usam uma thread só (R8); uso por coisa pela regra da janela, a única, e conector de plugin com `_` no nome (R3, R9, R10); conectores de plugin no `.mcp.json` sem `mcpServers`, por caminho no `plugin.json` e na entrada do marketplace, e a reserva sem conector no inventário (R9, R17).
- `packages/core/test/controlador-adaptadores.test.ts` — os mesmos formatos no custo do plugin, e caminho para fora da pasta fora da conta (R17).
- `apps/gerenciador/tests/interface/uso-e-transcripts.test.tsx` — tokens do plugin sem abrir a gaveta e a soma sem os itens sem número (R13); "Desativar todos" no período da tela, sem item ocupado nem pedido repetido (R14).
- O resto da tela não tem teste.

## Falhas conhecidas

- O índice gravado antes desta versão guarda o conector de plugin como `plugin:<nome cortado no primeiro _>`: esse uso antigo de um plugin com `_` no nome conta para o plugin com o nome cortado, se houver. `apps/gerenciador/src/interface/src/state/derived.ts:62`
- Dois plugins cujos `<plugin>_<servidor>` dão o mesmo texto somam o mesmo uso, porque o nome da ferramenta não separa o plugin do servidor: plugin `a` com servidor `b_c` e plugin `a_b` com servidor `c` dão os dois `plugin:a_b_c`. `apps/gerenciador/src/interface/src/state/derived.ts:66`
- A reserva de R9 vale para plugin sem conector lido: o plugin `meu`, sem conector, soma o uso do conector do plugin `meu_x`. `apps/gerenciador/src/interface/src/state/derived.ts:61`
- Só lê o histórico do Claude Code. Cursor, Codex e outras IAs não contam.
- Os tokens são estimativa: `claude plugin details` para plugin e descrição/4 + 20 para skill. Conector não tem número.
- Hooks, regras e instruções (`CLAUDE.md`) não entram na conta do que pesa.
