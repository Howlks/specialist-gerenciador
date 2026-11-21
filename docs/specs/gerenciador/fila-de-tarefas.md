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
R8. Passo com `unlessExists` é pulado se o caminho já existe.
R9. Erro num passo de um item pula os passos seguintes desse item e segue para o próximo item.
R10. Erro num passo fora de item (pré-requisito), sem tolerância (`lenient`), encerra a tarefa.
R11. Estado final: `error` se algum item ou passo falhou; senão `manual` se sobrou passo da pessoa; senão `done`.
R12. Aprovação: a tarefa fica em `waiting` com o comando e o sha256. Aceitar roda o passo de novo; recusar falha o passo.
R13. Cancelar tarefa na fila só marca `canceled`. Cancelar tarefa rodando ou em espera também mata os processos filhos; um passo `fn` não é interrompido: a fila só segue quando ele termina. Cancelar na espera de aprovação mantém `canceled`.
R14. "Limpar" tira as tarefas terminadas e devolve a lista só para a janela que pediu.
R15. Depois de cada tarefa: instalação com `ok` marca o item no registro; voltar com `ok` tira a versão usada; reescaneia; sincroniza a conta; em instalar, atualizar e voltar, reconfere as atualizações dos alvos.
R16. Na janela, a tarefa em `waiting` fica sempre aberta e não fecha. Rodando, na fila ou a primeira da lista abre sozinha, e a pessoa pode fechar e abrir. Depois da espera, a tarefa segue aberta até a pessoa fechar.
R17. A janela mostra: estado, barra de progresso, aprovação (aceitar ou recusar), "Sua vez" (copiar comando, abrir página, marcar como feito), passos, log e "copiar log".
R18. Tarefa de atualizar mostra "Novidades da versão" de até 5 itens.
R19. Quando uma tarefa que já está na lista da janela passa a `done`, `manual` ou `error`, a janela mostra um aviso na tela, uma vez por tarefa. `canceled` não avisa, nem tarefa que chega à janela já terminada. Com "Avisos" ligado, permissão do navegador concedida e a janela fora de vista, também manda uma notificação.
R20. `cancel` e `clearJobs` não pedem a chave da janela; `answer` pede.
R21. Aceitar repassa ao passo o texto recebido (até 2000 caracteres) como sha aceito. O agente não compara esse texto com o sha256 mostrado; a janela manda o sha256 da aprovação.
R22. Passo `exec`, `shell` ou `fn` cria o `cwd` se ele não existe. Programa ausente põe `! <arquivo>: not found` no log e o passo falha, salvo `lenient`. Passo com `refreshPath` (os pré-requisitos) relê o PATH depois de rodar.
R23. Exceção num passo vira `error`, mesmo com `lenient`. Fora de item, com `lenient`, a tarefa segue.
R24. Barra de progresso: 100% em qualquer estado final; antes disso, passos em `ok`, `error`, `manual`, `skipped` ou `canceled` sobre o total, sem contar `header`. O botão Cancelar só aparece em `queued`, `running` e `waiting`.
R25. Com "Avisos" ligado, a permissão de notificação é pedida no clique que começa uma tarefa; ligar "Avisos" nos ajustes também pede.
R26. Tarefa que chega à janela tira os alvos dela da lista de pendentes.

## Arquivos

- `apps/gerenciador/src/agente/jobs.ts:45` — a fila; execução de uma tarefa em `:128`; cancelar, responder e limpar em `:201`
- `apps/gerenciador/src/agente/rpc.ts:184` — `cancel`, `answer` e `clearJobs` vindos da janela
- `apps/gerenciador/src/agente/controller.ts:168` — o que roda depois de cada tarefa
- `apps/gerenciador/src/agente/exec.ts:118` — processos filhos
- `apps/gerenciador/src/interface/src/features/activity/ActivityScreen.tsx:42` — quais tarefas abrem e "Limpar"
- `apps/gerenciador/src/interface/src/features/activity/JobCard.tsx:20` — cartão da tarefa
- `apps/gerenciador/src/interface/src/features/activity/ManualSteps.tsx:9` — "Sua vez"
- `apps/gerenciador/src/interface/src/state/events.ts:13` — tarefa chegando à janela e aviso de fim
- `apps/gerenciador/src/interface/src/lib/avisos.ts:6` — pedido de permissão (`:6`) e notificação (`:10`)

## Testes

- `apps/gerenciador/tests/agente/core.test.ts` — passos, passo manual, erro tolerado, aprovação, cancelar, limite de 60 e ordem.
- `apps/gerenciador/tests/interface/regressoes.test.tsx` — o "há quanto tempo" avança com a tela aberta.
- Aprovar, cancelar e limpar pela janela, abrir e fechar tarefas e os avisos de fim não têm teste.

## Falhas conhecidas

- A fila não é gravada em disco: reiniciar o agente perde as tarefas e os logs.
- Cancelar mata todos os processos filhos do agente, inclusive os de uma verificação de atualizações ou de um scan em curso. `apps/gerenciador/src/agente/jobs.ts:212`
- Nenhum passo `exec` ou `shell` de tarefa tem limite de tempo: um comando preso segura a fila até alguém cancelar. `apps/gerenciador/src/agente/jobs.ts:97`
- Sem a chave da janela, qualquer chamada autenticada cancela tarefas ou limpa a lista. `apps/gerenciador/src/agente/rpc.ts:184`, `apps/gerenciador/src/agente/rpc.ts:187`
- Na espera de aprovação, clicar para fechar a tarefa não faz nada: `waiting` ignora o que a pessoa fechou. `apps/gerenciador/src/interface/src/features/activity/ActivityScreen.tsx:43`
- "Limpar" não manda evento: outras janelas abertas seguem mostrando as tarefas tiradas. `apps/gerenciador/src/agente/rpc.ts:187`
