# Fila de tarefas

> Estado: pronto · Área: gerenciador

## O que faz

Toda mudança vira uma tarefa com passos. A fila roda uma tarefa por vez, mostra o log ao vivo, deixa cancelar e para quando um comando pede aprovação. A tela Fila mostra tudo isso.

## Regras

R1. Uma tarefa por vez, na ordem de chegada.
R2. Tipos de tarefa: `install`, `update`, `enable`, `disable`, `remove`, `rollback`.
R3. Estados: `queued`, `running`, `waiting` (espera aprovação), `done`, `manual`, `error`, `canceled`.
R4. A lista guarda até 60 tarefas. As que ainda vão rodar nunca saem; saem as terminadas mais antigas.
R5. Log: até 3000 linhas por tarefa, 2000 caracteres por linha, sem códigos ANSI. Linhas em branco são descartadas e `\r` sozinho vira quebra de linha. A janela recebe as 400 últimas. Os envios de log são agrupados num só timer de 120 ms, que manda a tarefa que o armou.
R6. Tipos de passo: `header` (abre um item), `mkdir`, `exec`, `shell`, `fn`, `note`, `copy`, `open`.
R7. `note`, `copy` e `open` viram passo da pessoa (`manual`). Só `open` com `auto` abre sozinho (ajustes do sistema).
R8. Passo com `unlessExists` é pulado se o caminho já existe e, com `cloneOf`, é um clone desse endereço, com uma linha no log que diz que a pasta foi usada sem atualizar. Pasta que existe e não é clone desse endereço faz o passo falhar, com a pasta e o endereço no log, em português e em inglês, sem mexer nela (`nucleo/plano-de-instalacao.md` R24).
R9. Erro num passo de um item pula os passos seguintes desse item e segue para o próximo item.
R10. Erro num passo fora de item (pré-requisito), sem tolerância (`lenient`), encerra a tarefa.
R11. Estado final: `error` se algum item ou passo falhou; senão `manual` se sobrou passo da pessoa; senão `done`.
R12. Aprovação: a tarefa fica em `waiting` com o comando e o sha256. Aceitar roda o passo de novo; recusar falha o passo.
R13. Cancelar tarefa na fila marca `canceled` e roda o que vem depois de cada tarefa (R15), sem rodar os passos. Cancelar tarefa rodando ou em espera também mata só os processos que os passos dela abriram pelo executor do agente, os de passo `fn` inclusive. Processo aberto fora da fila, como os do scan e da verificação de atualizações, segue até terminar. Cancelar na espera de aprovação mantém `canceled`.
R14. "Limpar" tira as tarefas terminadas, devolve a lista à janela que pediu e manda a lista nova a todas as janelas pelo evento `jobs`; cada janela troca a lista que tem por ela.
R15. Depois de cada tarefa: instalação com `ok` marca o item no registro; voltar com `ok` tira a versão usada; reescaneia, o que tira a versão guardada que ficou igual à em uso (veja `voltar-ignorar-novidades.md`, R10); sincroniza a conta; em instalar, atualizar e voltar, reconfere as atualizações dos alvos.
R16. Na janela, a tarefa em `waiting` fica sempre aberta e não fecha. Rodando, na fila ou a primeira da lista abre sozinha, e a pessoa pode fechar e abrir. Depois da espera, a tarefa segue aberta até a pessoa fechar.
R17. A janela mostra: estado, barra de progresso, aprovação (aceitar ou recusar), "Sua vez" (copiar comando, abrir página, marcar como feito), passos, log e "copiar log".
R18. Tarefa de atualizar mostra "Novidades da versão" de até 5 itens.
R19. Quando uma tarefa que já está na lista da janela passa a `done`, `manual` ou `error`, a janela mostra um aviso na tela, uma vez por tarefa. `canceled` não avisa, nem tarefa que chega à janela já terminada. Com "Avisos" ligado, permissão do navegador concedida e a janela fora de vista, também manda uma notificação.
R20. `cancel`, `clearJobs` e `answer` pedem a chave da janela.
R21. Aceitar repassa ao passo o texto recebido (até 2000 caracteres) como sha aceito. O agente não compara esse texto com o sha256 mostrado; a janela manda o sha256 da aprovação.
R22. Passo `exec`, `shell` ou `fn` cria o `cwd` se ele não existe. Programa ausente põe `! <arquivo>: not found` no log e o passo falha, salvo `lenient`. Passo com `refreshPath` (os pré-requisitos) relê o PATH depois de rodar.
R23. Exceção num passo vira `error`, mesmo com `lenient`. Fora de item, com `lenient`, a tarefa segue.
R24. Barra de progresso: 100% em qualquer estado final; antes disso, passos em `ok`, `error`, `manual`, `skipped` ou `canceled` sobre o total, sem contar `header`. O botão Cancelar só aparece em `queued`, `running` e `waiting`.
R25. Com "Avisos" ligado, a permissão de notificação é pedida no clique que começa uma tarefa; ligar "Avisos" nos ajustes também pede.
R26. Tarefa que chega à janela tira os alvos dela da lista de pendentes.
R27. Cada passo `exec` ou `shell` tem dois limites: 15 minutos sem nenhuma saída e 2 horas no total. Um campo `timeout` (ms) no próprio passo vale no lugar dos dois. Ao estourar, os processos da tarefa morrem, o passo fica `error` como numa exceção (R23) e o log ganha uma linha com o limite.

## Arquivos

- `apps/gerenciador/src/agente/jobs.ts:58` — a fila; passo e limites de tempo em `:85`; execução de uma tarefa em `:185`; cancelar, responder e limpar em `:259`
- `apps/gerenciador/src/agente/rpc.ts:200-204` — `cancel`, `answer` e `clearJobs` vindos da janela
- `apps/gerenciador/src/agente/controller.ts:236` — o que roda depois de cada tarefa
- `apps/gerenciador/src/agente/exec.ts:125` — processos filhos; `:276` — a marca da tarefa em cada processo e a morte só dos dela
- `apps/gerenciador/src/interface/src/features/activity/ActivityScreen.tsx:42` — quais tarefas abrem e "Limpar"
- `apps/gerenciador/src/interface/src/features/activity/JobCard.tsx:20` — cartão da tarefa
- `apps/gerenciador/src/interface/src/features/activity/ManualSteps.tsx:9` — "Sua vez"
- `apps/gerenciador/src/interface/src/state/events.ts:13` — tarefa chegando à janela e aviso de fim
- `apps/gerenciador/src/interface/src/lib/avisos.ts:12` — pedido de permissão (`:12`) e notificação (`:26`)

## Testes

- `apps/gerenciador/tests/agente/core.test.ts` — passos, passo manual, erro tolerado, aprovação, cancelar, limite de 60 e ordem; `:477` — cancelar mata só os processos da tarefa (passo `exec` e `fn`), os limites de 15 minutos e de 2 horas e o `timeout` do passo (R13, R27).
- `apps/gerenciador/tests/agente/plano-de-instalacao.test.ts` — pasta que já existe e não é clone do endereço falha sem mudar; clone do mesmo endereço é pulado (R8).
- `apps/gerenciador/tests/interface/regressoes.test.tsx` — o "há quanto tempo" avança com a tela aberta.
- `apps/gerenciador/tests/agente/telas-instalados-descobrir.test.ts` e `apps/gerenciador/tests/interface/telas-instalados-descobrir.test.tsx` — "Limpar" manda o evento `jobs` e a janela troca a lista (R14).
- Aprovar e cancelar pela janela, abrir e fechar tarefas e os avisos de fim não têm teste.

## Falhas conhecidas

- A fila não é gravada em disco: reiniciar o agente perde as tarefas e os logs.
- O passo `fn` que manda para a lixeira abre o PowerShell ou o `gio` fora do executor do agente: cancelar não mata esse processo, e a fila só segue quando ele termina (até 10 minutos). `apps/gerenciador/src/agente/ops.ts:155`, `apps/gerenciador/src/agente/sistema.ts:41`
- Passo `fn` não tem limite de tempo próprio na fila: vale só o de cada programa que ele abre. `apps/gerenciador/src/agente/jobs.ts:110`
- Na espera de aprovação, clicar para fechar a tarefa não faz nada: `waiting` ignora o que a pessoa fechou. `apps/gerenciador/src/interface/src/features/activity/ActivityScreen.tsx:43`
