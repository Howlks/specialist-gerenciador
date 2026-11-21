# Confirmação na janela

> Estado: pronto · Área: gerenciador

## O que faz

Nada muda o computador sem um clique numa janela aberta pelo atalho ou pelo terminal. Uma chamada sem a chave da janela não roda: vira um pedido pendente, que a janela de verdade mostra para a pessoa confirmar.

## Regras

R1. Pedem a chave (`X-SA-Janela`): `install`, `update`, `toggle`, `remove`, `rollback`, `answer` (aceitar o comando de um marketplace) e `updateInstall` (reiniciar na versão nova).
R2. Sem a chave, a chamada responde 403 `confirmar` e não entra na fila.
R3. Sem a chave, `install`, `update`, `toggle`, `remove` e `rollback` guardam um pedido pendente (origem `link`) e mandam o evento `request`. `answer` e `updateInstall` só recusam.
R4. O pedido pendente de `update`, `toggle` e `remove` é por item do catálogo. O de `rollback` é pela chave da coisa instalada.
R5. Com nenhuma janela conectada, o agente abre uma janela nova no pedido pendente.
R6. Com a chave, a chamada limpa o pedido pendente e põe a tarefa na fila.
R7. Não pedem a chave: `boot`, `scan`, `check`, `plan`, `changelog`, `details`, `usage`, `hw`, `decode`, `settings`, `mark`, `open`, `pickFolder`, `cancel`, `clearJobs`, `ignoreVersion`, `dismissRequest`, `webList`, `webExport`, `webForget`, `updateCheck`, `updateDownload` e todas as de conta.
R8. Argumentos conferidos antes do uso: texto de até 500 caracteres, lista de até 200 textos de até 200, ajustes por lista permitida, alvo de `open` com um campo só (`url`, `path` ou `reveal`, até 2000).
R9. Na janela, o 403 `confirmar` fecha o modal aberto e mostra a faixa "Esta janela não foi aberta pelo atalho", com o botão "Abrir o gerenciador" (`POST /api/nova-janela`).
R10. Uma janela marcada como sem chave deixa de abrir pedidos pendentes: quem confirma é a janela nova.
R11. Modais de confirmação na janela: plano de instalar, remover, voltar versão, ação em lote (remover, desligar, ligar, atualizar) e apagar do Drive.
R12. Sem modal, direto para a fila: ligar e desligar, atualizar um item, "Atualizar tudo", "Desativar todos" os ociosos, aceitar comando e "Reiniciar e atualizar".

## Arquivos

- `apps/gerenciador/src/agente/rpc.ts:93` — `naJanela`: confere a chave ou guarda o pedido
- `apps/gerenciador/src/agente/rpc.ts:125` — chamadas que mudam o computador
- `apps/gerenciador/src/agente/rpc.ts:46` — conferência de argumentos
- `apps/gerenciador/src/agente/servidor.ts:293` — a chave vira `confirmado`; 403 `confirmar`
- `apps/gerenciador/src/agente/controller.ts:159` — pedido pendente
- `apps/gerenciador/src/agente/inicio.ts:74` — abre janela quando não há nenhuma
- `apps/gerenciador/src/interface/src/api/http.ts:100` — 403 vira o evento `sa:sem-chave`
- `apps/gerenciador/src/interface/src/App.tsx:64` — faixa de janela sem chave
- `apps/gerenciador/src/interface/src/features/shell/SemChave.tsx:6` — a faixa

## Testes

- `apps/gerenciador/tests/agente/confirmacao.test.ts` — só com cookie nada roda; com a chave a mesma chamada roda.
- `apps/gerenciador/tests/interface/janela.test.tsx` — chamada volta vazia, a faixa aparece e o botão pede outra janela.

## Falhas conhecidas

- Coisa instalada fora do catálogo (sem `itemId`) não gera pedido pendente em `update`, `toggle` e `remove`: só vem o 403. `apps/gerenciador/src/agente/rpc.ts:95`
- A janela trata o 403 como sucesso: mostra "Na fila", vai para a Fila e, no ligar e desligar, o item fica ocupado até recarregar. `apps/gerenciador/src/interface/src/state/actions.ts:107`
- `settings` troca a pasta base sem a chave. É nela que as instalações gravam. `apps/gerenciador/src/agente/rpc.ts:196`
- `webExport` grava arquivos `.zip` no disco e `open` abre qualquer pasta existente sem a chave. `apps/gerenciador/src/agente/rpc.ts:211`
- O contexto da chamada é um campo único e mutável. As conferências de chave rodam antes do primeiro `await`, então valem; `lang()` depois de um `await` pode usar o idioma de outra chamada. `apps/gerenciador/src/agente/rpc.ts:257`
