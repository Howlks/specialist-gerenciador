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
R10. O pedido da URL vale mais que o pedido pendente do `boot`.
R11. Instalar abre o plano. Remover, desligar, ligar e atualizar abrem a confirmação em lote. Voltar abre a confirmação de voltar versão. Nada roda antes do clique.
R12. No plano, ids fora do catálogo viram um aviso com até 5 nomes; com todos fora, o plano não abre. Na confirmação em lote, ids fora do catálogo saem sem aviso; com todos fora, nada abre. No voltar versão, chave sem versão guardada não abre nada.
R13. A confirmação em lote lista só o que está instalado e aceita a ação. Sem nenhum, o botão fica desligado. Com ao menos um, diz quais pedidos não estão instalados ali. Com a lista vazia, o título conta os ids pedidos. Enquanto a primeira leitura não termina, mostra "procurando".
R14. Fechar o plano que veio de `site` ou `link` descarta o pedido pendente (`dismissRequest`).
R15. Sem a chave da janela, chamar `install`, `update`, `toggle`, `remove` ou `rollback` responde 403 `confirmar` e guarda um pedido pendente com origem `link` e a ação (`install`, `update`, `enable`, `disable`, `remove`, `rollback`). `update`, `toggle` e `remove` levam o id do item; `rollback` leva a chave. `toggle`, `remove` e `rollback` com chave desconhecida devolvem `null` sem pedido.
R16. Rodar `install`, `update`, `toggle`, `remove` ou `rollback` pela janela zera o pedido pendente, mesmo quando a tarefa é de outro item.
R17. Janela sem chave (`needWindow`) não abre nenhum pedido e fecha o modal aberto.
R18. Um evento `request` abre o modal dele no lugar do modal aberto, sem perguntar.

## Arquivos

- `apps/gerenciador/src/agente/servidor.ts:315` — `/api/pedido`
- `apps/gerenciador/src/agente/inicio.ts:144` — `/api/pedido` vira pedido com origem `app`
- `apps/gerenciador/src/agente/controller.ts:217` — `handleRequest`
- `apps/gerenciador/src/agente/rpc.ts:101` — `naJanela`; `decode` e `dismissRequest` nas linhas 250 e 254
- `apps/gerenciador/src/interface/src/main.tsx:26` — parâmetros da URL
- `apps/gerenciador/src/interface/src/state/request-actions.ts:30` — qual modal abre
- `apps/gerenciador/src/interface/src/state/actions.ts:38` — abrir o plano e avisar ids desconhecidos
- `apps/gerenciador/src/interface/src/features/modals/BulkModal.tsx:11` — confirmação em lote

## Testes

- `apps/gerenciador/tests/interface/pedidos.test.tsx` — remover e desligar: lista, confirmação, cancelar, nada instalado.
- `apps/gerenciador/tests/interface/app.test.tsx` — id fora do catálogo avisa no plano em vez de sumir.
- `apps/gerenciador/tests/agente/agente.test.ts` — `/api/pedido` com o código do terminal chega ao agente.
- `apps/gerenciador/tests/agente/confirmacao.test.ts` e `versoes.test.ts` — chamada sem chave vira pedido pendente com a ação (R15), com controlador falso.
- Sem teste: o filtro de `handleRequest` (R2), a leitura da URL (`pedidoDaUrl`) e R16 a R18.

## Falhas conhecidas

- Um segundo link ou chamada apaga o pedido anterior sem aviso. `apps/gerenciador/src/agente/controller.ts:221`
- Um pedido novo troca o modal aberto (por exemplo, um plano em revisão) sem perguntar. `apps/gerenciador/src/interface/src/state/events.ts:38`
- A confirmação em lote sempre diz "Pedido vindo do site", mesmo quando veio de uma chamada sem chave. `apps/gerenciador/src/interface/src/features/modals/BulkModal.tsx:34`
- O terminal abre `/?instalar=` (`packages/cli/src/commands/abrir.ts:19`), e o plano mostra "Pedido vindo do site". `apps/gerenciador/src/interface/src/features/plan/PlanModal.tsx:50`
- Fechar a confirmação em lote, a de voltar versão ou o plano de origem `app` (terminal e conector) não descarta o pedido pendente: ele reaparece ao recarregar. `apps/gerenciador/src/interface/src/state/actions.ts:117`
- O pedido da URL esconde o pendente do `boot` nesta janela. Se o da URL não abrir nada, o pendente não aparece, fica no agente e volta na próxima janela. `apps/gerenciador/src/interface/src/main.tsx:63`
- Confirmação em lote e voltar versão sem nada conhecido somem sem aviso; só o plano avisa. `apps/gerenciador/src/interface/src/state/request-actions.ts:26` e `:33`
- `?desligar=` existe na janela, mas o site não gera esse caminho (veja as specs do site).
