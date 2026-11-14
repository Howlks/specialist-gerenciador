# Fila de tarefas

> Estado: pronto · Área: gerenciador

## O que faz

Toda mudança vira uma tarefa com passos. A fila roda uma tarefa por vez, mostra o log ao vivo, deixa cancelar e para quando um comando pede aprovação. A tela Fila mostra tudo isso.

## Regras

R1. Uma tarefa por vez, na ordem de chegada.
R2. Tipos de tarefa: `install`, `update`, `enable`, `disable`, `remove`, `rollback`.
R3. Estados: `queued`, `running`, `waiting` (espera aprovação), `done`, `manual`, `error`, `canceled`.
R4. A lista guarda até 60 tarefas. As que ainda vão rodar nunca saem; saem as terminadas mais antigas.
R5. Log: até 3000 linhas por tarefa, 2000 caracteres por linha, sem códigos ANSI. A janela recebe as 400 últimas. Envios são agrupados a cada 120 ms.
R6. Tipos de passo: `header` (abre um item), `mkdir`, `exec`, `shell`, `fn`, `note`, `copy`, `open`.
R7. `note`, `copy` e `open` viram passo da pessoa (`manual`). Só `open` com `auto` abre sozinho (ajustes do sistema).
R8. Passo com `unlessExists` é pulado se o caminho já existe.
R9. Erro num passo de um item pula os passos seguintes desse item e segue para o próximo item.
R10. Erro num passo fora de item (pré-requisito), sem tolerância (`lenient`), encerra a tarefa.
R11. Estado final: `error` se algum item ou passo falhou; senão `manual` se sobrou passo da pessoa; senão `done`.
R12. Aprovação: a tarefa fica em `waiting` com o comando e o sha256. Aceitar roda o passo de novo; recusar falha o passo.
R13. Cancelar tarefa na fila só marca `canceled`. Cancelar tarefa rodando também mata os processos filhos. Cancelar na espera de aprovação mantém `canceled`.
R14. "Limpar" tira as tarefas terminadas.
R15. Depois de cada tarefa: instalação com `ok` marca o item no registro; voltar com `ok` tira a versão usada; reescaneia; sincroniza a conta; em instalar, atualizar e voltar, reconfere as atualizações dos alvos.
R16. Na janela, a tarefa abre sozinha se está rodando, na fila, esperando, ou se é a primeira. A pessoa pode abrir e fechar.
R17. A janela mostra: estado, barra de progresso, aprovação (aceitar ou recusar), "Sua vez" (copiar comando, abrir página, marcar como feito), passos, log e "copiar log".
R18. Tarefa de atualizar mostra "Novidades da versão" de até 5 itens.
R19. Ao terminar, a janela mostra um aviso na tela. Com "Avisos" ligado e a janela em segundo plano, manda uma notificação do navegador.

## Arquivos

- `apps/gerenciador/src/agente/jobs.ts:45` — a fila
- `apps/gerenciador/src/agente/jobs.ts:128` — execução de uma tarefa
- `apps/gerenciador/src/agente/jobs.ts:201` — cancelar, responder, limpar
- `apps/gerenciador/src/agente/controller.ts:168` — o que roda depois de cada tarefa
- `apps/gerenciador/src/agente/exec.ts:118` — processos filhos
- `apps/gerenciador/src/interface/src/features/activity/JobCard.tsx:20` — cartão da tarefa
- `apps/gerenciador/src/interface/src/features/activity/ManualSteps.tsx:9` — "Sua vez"
- `apps/gerenciador/src/interface/src/state/events.ts:13` — avisos de fim de tarefa
- `apps/gerenciador/src/interface/src/lib/avisos.ts:6` — notificação do navegador

## Testes

- `apps/gerenciador/tests/agente/core.test.ts` — passos, passo manual, erro tolerado, aprovação, cancelar, limite de 60 e ordem.
- `apps/gerenciador/tests/interface/regressoes.test.tsx` — o "há quanto tempo" avança com a tela aberta.
- Aprovar, cancelar e limpar pela janela não têm teste.

## Falhas conhecidas

- A fila não é gravada em disco: reiniciar o agente perde as tarefas e os logs.
- Cancelar mata todos os processos filhos do agente, inclusive os de uma verificação de atualizações ou de um scan em curso. `apps/gerenciador/src/agente/jobs.ts:212`
- Nenhum passo `exec` ou `shell` de tarefa tem limite de tempo: um comando preso segura a fila até alguém cancelar. `apps/gerenciador/src/agente/jobs.ts:97`
