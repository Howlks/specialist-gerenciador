# Pedidos externos

> Estado: pronto · Área: gerenciador

## O que faz

O site, o terminal e o conector MCP não instalam nada. Eles entregam um pedido ao agente, e a janela abre o plano ou a confirmação. Uma chamada que tenta mudar algo sem a chave da janela também vira pedido. O tratamento do link `specialist-agent://` fica em `packages/cli` e `packages/core/src/link.ts` (veja as specs do núcleo).

## Regras

R1. `POST /api/pedido {ids}`: de 1 a 200 ids, cada um texto com menos de 120 caracteres; senão 400 `ids`. Não tira repetidos nem confere o formato do id. A ação é sempre instalar, com origem `app`.
R2. O agente descarta o que não conhece: no voltar versão, a chave que não está na última leitura do que está instalado; nas outras ações, o id fora do catálogo. Se não sobrar nenhum, nada acontece.
R3. Só existe um pedido pendente. Um pedido novo substitui o anterior.
R4. Pedido aceito: evento `request` para as janelas abertas. Sem janela aberta, o agente abre uma.
R5. O pedido pendente vai no `boot`. Uma janela aberta depois ainda o mostra.
R6. Parâmetros da URL da janela, nesta precedência: `?voltar=<chave>` (origem `link`), `?remover=a,b` ou `?desligar=a,b` (origem `site`), `?instalar=a,b` e `?codigo=SA-…` (origem `site`). A URL é limpa em seguida.
R7. Listas da URL: separadas por vírgula, sem vazios, no máximo 200.
R8. `?voltar` só aceita `^[\w:@./-]{1,200}$` e abre a confirmação de voltar versão, se houver versão guardada para essa chave.
R9. `?codigo` é decodificado pelo agente (`decode`), que devolve só ids do catálogo. Código que não abre nenhum item vira um aviso "não achei", com os 80 primeiros caracteres.
R10. O pedido da URL abre primeiro; o pendente do `boot` vem em seguida, como um evento `request` (R18). O da URL não esconde o pendente, nem quando não abre nada.
R11. Instalar abre o plano. Remover, desligar, ligar e atualizar abrem a confirmação em lote. Voltar abre a confirmação de voltar versão. Nada roda antes do clique.
R12. No plano, ids fora do catálogo viram um aviso com até 5 nomes; com todos fora, o plano não abre. Na confirmação em lote, ids fora do catálogo saem sem aviso; com todos fora, nada abre. No voltar versão, chave sem versão guardada não abre nada.
R13. A confirmação em lote lista só o que está instalado e aceita a ação. Sem nenhum, o botão fica desligado. Com ao menos um, diz quais pedidos não estão instalados ali. Com a lista vazia, o título conta os ids pedidos. Enquanto a primeira leitura não termina, mostra "procurando".
R14. Fechar (Cancelar ou Esc) o plano, a confirmação em lote ou a de voltar versão aberto pelo pedido pendente do agente descarta esse pedido (`dismissRequest`), de qualquer origem. Fechar o modal do pedido da URL ou de um clique na própria janela não descarta nada.
R15. Sem a chave da janela, chamar `install`, `update`, `toggle`, `remove` ou `rollback` responde 403 `confirmar` e guarda um pedido pendente com origem `link` e a ação (`install`, `update`, `enable`, `disable`, `remove`, `rollback`). `update`, `toggle` e `remove` levam o id do item; `rollback` leva a chave. `toggle`, `remove` e `rollback` com chave desconhecida devolvem `null` sem pedido.
R16. Rodar `install`, `update`, `toggle`, `remove` ou `rollback` pela janela zera o pedido pendente só quando a tarefa o atende: a mesma ação (instalar, no pedido sem ação) e ao menos um item dele (no voltar versão, a chave). Tarefa de outro item ou de outra ação não mexe nele.
R17. Janela sem chave (`needWindow`) não abre nenhum pedido e fecha o modal aberto.
R18. Um evento `request` sem modal aberto abre o modal dele. Com um modal aberto (por exemplo, um plano em revisão com "li os avisos" marcado), o modal fica como está, o pedido espera e a janela avisa "Chegou outro pedido"; ele abre quando o modal fechar. O modal do pedido anterior deixa de ser o do pendente: fechá-lo não descarta o novo. O `null` (R19) tira também o pedido que esperava.
R19. O pedido pendente que sai (R14 ou R16) manda o evento `request` com `null`, uma vez. A janela que mostra o modal desse pedido o fecha, para ninguém confirmar duas vezes; o modal da URL ou de um clique na janela fica.

## Arquivos

- `apps/gerenciador/src/agente/servidor.ts:315` — `/api/pedido`
- `apps/gerenciador/src/agente/inicio.ts:144` — `/api/pedido` vira pedido com origem `app`
- `apps/gerenciador/src/agente/controller.ts:210` — `handleRequest`; `:303` o pedido que sai manda `request` com `null`
- `apps/gerenciador/src/agente/rpc.ts:101` — `naJanela`; `decode` e `dismissRequest` nas linhas 250 e 254; `atendeu` (R16) na linha 288
- `apps/gerenciador/src/interface/src/main.tsx:26` — parâmetros da URL; `apps/gerenciador/src/interface/src/App.tsx:73` — pedido da URL e o pendente do `boot`; `:62` — o pedido que esperava abre quando o modal fecha
- `apps/gerenciador/src/interface/src/state/request-actions.ts:34` — qual modal abre; `:44` — `receiveRequest`, o pedido pendente, o que espera e o `null`
- `apps/gerenciador/src/interface/src/state/actions.ts:38` — abrir o plano e avisar ids desconhecidos
- `apps/gerenciador/src/interface/src/features/modals/BulkModal.tsx:11` — confirmação em lote

## Testes

- `apps/gerenciador/tests/interface/pedidos.test.tsx` — remover e desligar: lista, confirmação, cancelar, nada instalado.
- `apps/gerenciador/tests/interface/app.test.tsx` — id fora do catálogo avisa no plano em vez de sumir.
- `apps/gerenciador/tests/agente/agente.test.ts` — `/api/pedido` com o código do terminal chega ao agente.
- `apps/gerenciador/tests/agente/confirmacao.test.ts` e `versoes.test.ts` — chamada sem chave vira pedido pendente com a ação (R15), com controlador falso.
- `apps/gerenciador/tests/interface/pedidos-e-modais.test.tsx` — cancelar o modal do pedido pendente o descarta e o da URL não (R14); `null` fecha só o modal do pendente (R19); o pedido da URL não esconde o pendente (R10); pedido novo com modal aberto espera, e fechar o modal anterior não o descarta (R18).
- `apps/gerenciador/tests/agente/pedidos-e-modais.test.ts` — o pedido que sai manda `null` uma vez (R19); tarefa de outro item ou de outra ação não zera o pedido (R16).
- Sem teste: o filtro de `handleRequest` (R2) e a leitura da URL (`pedidoDaUrl`).

## Falhas conhecidas

- Um segundo link ou chamada apaga o pedido anterior sem aviso. `apps/gerenciador/src/agente/controller.ts:214`- A confirmação em lote sempre diz "Pedido vindo do site", mesmo quando veio de uma chamada sem chave. `apps/gerenciador/src/interface/src/features/modals/BulkModal.tsx:34`
- O terminal abre `/?instalar=` (`packages/cli/src/commands/abrir.ts:19`), e o plano mostra "Pedido vindo do site". `apps/gerenciador/src/interface/src/features/plan/PlanModal.tsx:48`
- Confirmação em lote e voltar versão sem nada conhecido somem sem aviso; só o plano avisa. `apps/gerenciador/src/interface/src/state/request-actions.ts:26` e `:36`
- `?desligar=` existe na janela, mas o site não gera esse caminho (veja as specs do site).
