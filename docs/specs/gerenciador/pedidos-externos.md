# Pedidos externos

> Estado: pronto · Área: gerenciador

## O que faz

O site, o terminal e o conector MCP não instalam nada. Eles entregam um pedido ao agente, e a janela abre o plano ou a confirmação. O tratamento do link `specialist-agent://` fica em `packages/cli` e `packages/core/src/link.ts` (veja as specs do núcleo).

## Regras

R1. `POST /api/pedido {ids}`: de 1 a 200 ids, cada um com menos de 120 caracteres; senão 400 `ids`. A ação é sempre instalar, com origem `app`.
R2. O agente descarta os ids fora do catálogo. Se não sobrar nenhum, nada acontece.
R3. Só existe um pedido pendente. Um pedido novo substitui o anterior.
R4. Pedido aceito: evento `request` para as janelas abertas. Sem janela aberta, o agente abre uma.
R5. O pedido pendente vai no `boot`. Uma janela aberta depois ainda o mostra.
R6. Parâmetros da URL da janela, nesta precedência: `?voltar=<chave>`, `?remover=a,b` ou `?desligar=a,b`, `?instalar=a,b`, `?codigo=SA-…`. A URL é limpa em seguida.
R7. Listas da URL: separadas por vírgula, sem vazios, no máximo 200.
R8. `?voltar` só aceita `^[\w:@./-]{1,200}$` e abre a confirmação de voltar versão, se houver versão guardada para essa chave.
R9. `?codigo` é decodificado pelo agente (`decode`), que devolve só ids do catálogo. Código que não abre nenhum item vira um aviso "não achei", com os 80 primeiros caracteres.
R10. O pedido da URL vale mais que o pedido pendente do `boot`.
R11. Instalar abre o plano. Remover, desligar, ligar e atualizar abrem a confirmação em lote. Voltar abre a confirmação de voltar versão. Nada roda antes do clique.
R12. Ids fora do catálogo viram um aviso com até 5 nomes. Com todos fora, nenhum modal abre.
R13. A confirmação em lote lista só o que está instalado e aceita a ação. Sem nenhum, o botão fica desligado. Enquanto a primeira leitura não termina, mostra "procurando".
R14. Fechar o plano que veio de `site` ou `link` descarta o pedido pendente (`dismissRequest`).

## Arquivos

- `apps/gerenciador/src/agente/servidor.ts:315` — `/api/pedido`
- `apps/gerenciador/src/agente/controller.ts:159` — `handleRequest`
- `apps/gerenciador/src/agente/rpc.ts:220` — `decode` e `dismissRequest`
- `apps/gerenciador/src/interface/src/main.tsx:26` — parâmetros da URL
- `apps/gerenciador/src/interface/src/state/request-actions.ts:30` — qual modal abre
- `apps/gerenciador/src/interface/src/state/actions.ts:37` — abrir o plano e avisar ids desconhecidos
- `apps/gerenciador/src/interface/src/features/modals/BulkModal.tsx:11` — confirmação em lote

## Testes

- `apps/gerenciador/tests/interface/pedidos.test.tsx` — remover e desligar: lista, confirmação, cancelar, nada instalado.
- `apps/gerenciador/tests/interface/app.test.tsx` — id fora do catálogo avisa em vez de sumir.
- A leitura da URL (`pedidoDaUrl`) não tem teste.

## Falhas conhecidas

- Um segundo link ou chamada apaga o pedido anterior sem aviso. `apps/gerenciador/src/agente/controller.ts:163`
- A confirmação em lote sempre diz "Pedido vindo do site", mesmo quando veio de uma chamada sem chave. `apps/gerenciador/src/interface/src/features/modals/BulkModal.tsx:33`
- Fechar a confirmação em lote ou a de voltar versão não descarta o pedido pendente: ele reaparece ao recarregar. `apps/gerenciador/src/interface/src/state/actions.ts:86`
- `?desligar=` existe na janela, mas o site não gera esse caminho (veja as specs do site).
