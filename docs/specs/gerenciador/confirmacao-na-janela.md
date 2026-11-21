# Confirmação na janela

> Estado: pronto · Área: gerenciador

## O que faz

Instalar, atualizar, ligar, desligar, remover, voltar versão, aceitar comando e reiniciar na versão nova só rodam com a chave de uma janela aberta pelo atalho ou pelo terminal. Uma chamada sem a chave não roda: vira um pedido pendente, que a janela de verdade mostra para a pessoa confirmar. As outras chamadas não pedem a chave.

## Regras

R1. Pedem a chave (`X-SA-Janela`): `install`, `update`, `toggle`, `remove`, `rollback`, `answer` (aceitar ou recusar o comando de um marketplace, inclusive com valor `null`) e `updateInstall` (reiniciar na versão nova).
R2. Sem a chave, a chamada responde 403 `confirmar` e não entra na fila.
R3. Sem a chave, `install`, `update`, `toggle`, `remove` e `rollback` guardam um pedido pendente (origem `link`) e mandam o evento `request`. `answer` e `updateInstall` só recusam. Ids fora do catálogo são descartados; sem nenhum id conhecido, não há pedido nem evento.
R4. O pedido pendente de `update`, `toggle` e `remove` é por item do catálogo. O de `rollback` é pela chave da coisa instalada.
R5. Com nenhuma janela conectada, o agente abre uma janela nova no pedido pendente.
R6. Com a chave, a chamada zera o pedido pendente, sem mandar evento, e põe a tarefa na fila.
R7. Não pedem a chave: `boot`, `scan`, `check`, `plan`, `changelog`, `details`, `usage`, `hw`, `decode`, `settings`, `mark`, `open`, `copy` (devolve `false`), `pickFolder`, `cancel`, `clearJobs`, `ignoreVersion`, `dismissRequest`, `webList`, `webExport`, `webForget`, `updateCheck`, `updateDownload` e todas as de conta, inclusive `accountErase`.
R8. Argumentos conferidos antes do uso: texto de até 500 caracteres, lista de até 200 textos de até 200, ajustes por lista permitida, alvo de `open` com um campo só (`url`, `path` ou `reveal`, até 2000). Argumento inválido responde 500 com o nome da conferência (`texto`, `lista`, `alvo`).
R9. `toggle` e `remove` com chave que não existe ou sem a permissão (`can.toggle`, `can.remove`), e `rollback` sem versão guardada, respondem 200 `null` antes de conferir a chave da janela: sem 403 e sem pedido.
R10. Na janela, o 403 `confirmar` fecha o modal aberto e mostra a faixa "Esta janela não foi aberta pelo atalho", com o botão "Abrir o gerenciador" (`POST /api/nova-janela`).
R11. Uma janela marcada como sem chave deixa de abrir pedidos pendentes: quem confirma é a janela nova.
R12. Modais de confirmação na janela: plano de instalar, remover, voltar versão, ação em lote (remover, desligar, ligar, atualizar) e apagar do Drive. O de apagar do Drive é só da tela: o agente apaga sem a chave.
R13. Sem modal, direto para a fila: ligar e desligar, atualizar um item, "Atualizar tudo", "Desativar todos" os ociosos, aceitar comando e "Reiniciar e atualizar".
R14. A janela troca o código de uso único do `#` da URL (vale 2 minutos) pela chave em `POST /api/janela`. Código inválido ou vencido responde 403 `janela`.
R15. A janela guarda a chave na memória e no `localStorage` do endereço. O agente guarda o resumo das 20 chaves mais novas no arquivo do usuário (permissão 600), e elas valem depois de reiniciar.
R16. `POST /api/pedido`, com o cookie ou com o código secreto (`Bearer`), cria um pedido pendente de instalar com origem `app`. Pede de 1 a 200 ids de menos de 120 caracteres; fora disso, 400 `ids`. O terminal e o conector MCP usam esse caminho e nunca rodam nada.

## Arquivos

- `apps/gerenciador/src/agente/rpc.ts:93` — `naJanela`: confere a chave ou guarda o pedido
- `apps/gerenciador/src/agente/rpc.ts:125` — chamadas que mudam o computador
- `apps/gerenciador/src/agente/rpc.ts:46` — conferência de argumentos
- `apps/gerenciador/src/agente/servidor.ts:119` — chaves de janela guardadas; `:293` a chave vira `confirmado` e o 403 `confirmar`; `:315` `/api/pedido`
- `apps/gerenciador/src/agente/controller.ts:159` — pedido pendente
- `apps/gerenciador/src/agente/inicio.ts:74` — abre janela quando não há nenhuma
- `apps/gerenciador/src/interface/src/api/http.ts:26` — troca do código pela chave; `:100` o 403 vira o evento `sa:sem-chave`
- `apps/gerenciador/src/interface/src/App.tsx:64` — faixa de janela sem chave
- `apps/gerenciador/src/interface/src/features/shell/SemChave.tsx:6` — a faixa
- `packages/cli/src/agente/abrir.ts:73` — pedido do terminal e do conector MCP

## Testes

- `apps/gerenciador/tests/agente/confirmacao.test.ts` — só com cookie nada roda; com a chave a mesma chamada roda; a chave vale depois de reiniciar.
- `apps/gerenciador/tests/interface/janela.test.tsx` — chamada volta vazia, a faixa aparece e o botão pede outra janela.

## Falhas conhecidas

- Sem id do catálogo (coisa instalada fora dele em `update`, `toggle` e `remove`, ou ids desconhecidos em `install`), não há pedido pendente: só vem o 403. `apps/gerenciador/src/agente/rpc.ts:95`, `apps/gerenciador/src/agente/controller.ts:161`
- A janela trata o 403 como sucesso: mostra "Na fila", vai para a Fila e, no ligar e desligar, o item fica ocupado até recarregar. `apps/gerenciador/src/interface/src/state/actions.ts:107`
- `settings` troca a pasta base sem a chave. É nela que as instalações gravam. `apps/gerenciador/src/agente/rpc.ts:196`
- Sem a chave, `webExport` grava `.zip` no disco, `webForget` apaga `.zip` do disco e `open` abre qualquer pasta existente. `apps/gerenciador/src/agente/rpc.ts:227`, `apps/gerenciador/src/agente/web.ts:80`, `apps/gerenciador/src/agente/rpc.ts:234`, `apps/gerenciador/src/agente/rpc.ts:211`
- Sem a chave, `accountErase` apaga os dados do Drive, `mark` grava no registro, `cancel` para tarefas e `ignoreVersion` esconde atualizações. `apps/gerenciador/src/agente/rpc.ts:248`, `apps/gerenciador/src/agente/rpc.ts:203`, `apps/gerenciador/src/agente/rpc.ts:184`, `apps/gerenciador/src/agente/rpc.ts:169`
- A chave fica no `localStorage` do endereço: uma aba aberta depois no mesmo endereço, sem o atalho, herda a chave e confirma. `apps/gerenciador/src/interface/src/api/http.ts:18`, `apps/gerenciador/src/interface/src/api/http.ts:36`
- Ao confirmar com a chave, o pedido pendente some sem evento: outra janela com o modal do pedido aberto não é avisada. `apps/gerenciador/src/agente/rpc.ts:127`
- Argumento inválido responde 500 e vai para o log como falha do agente, não 400. `apps/gerenciador/src/agente/servidor.ts:298`
- O contexto da chamada é um campo único e mutável. As conferências de chave rodam antes do primeiro `await`, então valem; `lang()` depois de um `await` pode usar o idioma de outra chamada. `apps/gerenciador/src/agente/rpc.ts:257`
