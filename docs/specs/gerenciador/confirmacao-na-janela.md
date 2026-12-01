# Confirmação na janela

> Estado: pronto · Área: gerenciador

## O que faz

Instalar, atualizar, ligar, desligar, remover, voltar versão, aceitar comando e reiniciar na versão nova só rodam com a chave de uma janela aberta pelo atalho ou pelo terminal. Uma chamada sem a chave não roda: vira um pedido pendente, que a janela de verdade mostra para a pessoa confirmar. Toda chamada que muda algo, até metadado e lista, também pede a chave. Só as de leitura não pedem.

## Regras

R1. Pedem a chave (`X-SA-Janela`): `install`, `update`, `toggle`, `remove`, `rollback`, `answer` (aceitar ou recusar o comando de um marketplace, inclusive com valor `null`), `updateInstall` (reiniciar na versão nova), `settings` (todo ajuste, com ou sem `base`), `mark`, `ignoreVersion`, `cancel`, `clearJobs`, `pickFolder`, `open`, `webExport`, `webForget`, `accountLogin`, `accountLogout`, `accountDismiss` e `accountErase`.
R2. Sem a chave, a chamada responde 403 `confirmar` e não entra na fila.
R3. Sem a chave, `install`, `update`, `toggle`, `remove` e `rollback` guardam um pedido pendente (origem `link`) e mandam o evento `request`. As demais chamadas que pedem a chave só recusam (o 403 leva `guardado: false`). Ids fora do catálogo são descartados; sem nenhum id conhecido, não há pedido nem evento.
R4. O pedido pendente de `update`, `toggle` e `remove` é por item do catálogo. O de `rollback` é pela chave da coisa instalada.
R5. Com nenhuma janela conectada, o agente abre uma janela nova no pedido pendente.
R6. Com a chave, a chamada zera o pedido pendente, sem mandar evento, e põe a tarefa na fila.
R7. Não pedem a chave: `boot`, `scan`, `check`, `plan`, `changelog`, `details`, `usage`, `hw`, `decode`, `copy` (devolve `false`), `dismissRequest`, `webList`, `updateCheck`, `updateDownload`, `accountCancel`, `accountSync` e `accountFocus`. `dismissRequest`, `updateDownload`, `accountSync` e `accountFocus` gravam algo (o pedido pendente, um arquivo baixado, o Drive) e seguem sem chave: ver as falhas conhecidas.
R8. Argumentos conferidos antes do uso: texto de até 500 caracteres, lista de até 200 textos de até 200, ajustes por lista permitida, alvo de `open` com um campo só (`url`, `path` ou `reveal`, até 2000). Argumento inválido responde 400 `argumento`; o nome da conferência (`texto`, `lista`, `alvo`) vai só para o log, como aviso.
R9. `toggle` e `remove` com chave que não existe ou sem a permissão (`can.toggle`, `can.remove`), e `rollback` sem versão guardada, respondem 200 `null` antes de conferir a chave da janela: sem 403 e sem pedido.
R10. Na janela, o 403 `confirmar` fecha o modal aberto e mostra a faixa "Esta janela não foi aberta pelo atalho", com o botão "Abrir o gerenciador" (`POST /api/nova-janela`).
R11. Uma janela marcada como sem chave deixa de abrir pedidos pendentes: quem confirma é a janela nova.
R12. Modais de confirmação na janela: plano de instalar, remover, voltar versão, ação em lote (remover, desligar, ligar, atualizar) e apagar do Drive. O modal não dispensa a chave: `accountErase` também a pede (R1).
R13. Sem modal, direto para a fila: ligar e desligar, atualizar um item, "Atualizar tudo", "Desativar todos" os ociosos, aceitar comando e "Reiniciar e atualizar".
R14. A janela troca o código de uso único do `#` da URL (vale 2 minutos) pela chave em `POST /api/janela`. Código inválido ou vencido responde 403 `janela`.
R15. A janela guarda a chave na memória e no `localStorage` do endereço. O agente guarda o resumo das 20 chaves mais novas no arquivo do usuário (permissão 600), e elas valem depois de reiniciar.
R16. `POST /api/pedido`, com o cookie ou com o código secreto (`Bearer`), cria um pedido pendente de instalar com origem `app`. Pede de 1 a 200 ids de menos de 120 caracteres; fora disso, 400 `ids`. O terminal e o conector MCP usam esse caminho e nunca rodam nada.
R17. Quando a chamada volta vazia pelo 403 `confirmar`, a janela não mostra "Na fila" nem "Desativando", não vai para a Fila e tira o item de `pending`, para ele não ficar ocupado. Vale para `update`, `updateAll`, `toggle`, `disableIdle`, `remove` e `confirmPlan`.

## Arquivos

- `apps/gerenciador/src/agente/rpc.ts:130` — `naJanela`: confere a chave ou guarda o pedido
- `apps/gerenciador/src/agente/rpc.ts:162` — chamadas que mudam o computador
- `apps/gerenciador/src/agente/rpc.ts:59` — conferência de argumentos; `:115` — o contexto de cada chamada
- `apps/gerenciador/src/agente/servidor.ts:134` — chaves de janela guardadas; `:322` a chave vira `confirmado`; `:327` o 403 `confirmar`; `:331` o 400 `argumento`; `:358` `/api/pedido`
- `apps/gerenciador/src/agente/controller.ts:209` — pedido pendente
- `apps/gerenciador/src/agente/inicio.ts:108` — abre janela quando não há nenhuma
- `apps/gerenciador/src/interface/src/api/http.ts:26` — troca do código pela chave; `:103` o 403 vira o evento `sa:sem-chave`
- `apps/gerenciador/src/interface/src/state/actions.ts:129` — o que a janela faz quando a chamada volta vazia
- `apps/gerenciador/src/interface/src/App.tsx:64` — faixa de janela sem chave
- `apps/gerenciador/src/interface/src/features/shell/SemChave.tsx:6` — a faixa
- `packages/cli/src/agente/abrir.ts:73` — pedido do terminal e do conector MCP

## Testes

- `apps/gerenciador/tests/agente/confirmacao.test.ts` — só com cookie nada roda; com a chave a mesma chamada roda; a chave vale depois de reiniciar; `:184` e `:206` — ajustes, abrir, `.zip`, dados do Drive, metadado e lista pedem a chave (R1); `:246` — cada chamada segue com o idioma e a chave dela.
- `apps/gerenciador/tests/interface/janela.test.tsx` — chamada volta vazia, a faixa aparece e o botão pede outra janela; `:62` — depois do 403, nada de "Na fila", a tela fica e o item não fica ocupado (R17).
- `apps/gerenciador/tests/agente/agente.test.ts:696` — argumento inválido responde 400 `argumento` e vira aviso no log (R8).

## Falhas conhecidas

- Sem id do catálogo (coisa instalada fora dele em `update`, `toggle` e `remove`, ou ids desconhecidos em `install`), não há pedido pendente: só vem o 403. `apps/gerenciador/src/agente/rpc.ts:132`, `apps/gerenciador/src/agente/controller.ts:211`
- Sem a chave, `dismissRequest` zera o pedido pendente, `updateDownload` grava o arquivo da versão nova e `accountSync` e `accountFocus` gravam no Drive. Mudam pouco ou só o que o agente já faria sozinho, mas a frase "mudança pede a chave" não vale para elas. `apps/gerenciador/src/agente/rpc.ts`
- `confirmRollback` com a chave e retorno vazio (sem passos ou sem versão anterior) mostra só o aviso de erro genérico. `apps/gerenciador/src/interface/src/state/request-actions.ts`
- A chave fica no `localStorage` do endereço: uma aba aberta depois no mesmo endereço, sem o atalho, herda a chave e confirma. `apps/gerenciador/src/interface/src/api/http.ts:18`, `apps/gerenciador/src/interface/src/api/http.ts:36`
- Ao confirmar com a chave, o pedido pendente some sem evento: outra janela com o modal do pedido aberto não é avisada. `apps/gerenciador/src/agente/rpc.ts:168`
