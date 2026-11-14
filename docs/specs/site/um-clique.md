# Um clique (links `specialist-agent://`)

> Estado: pronto · Área: site

## O que faz
Os botões "Instalar" e "Remover" do site abrem o gerenciador no computador da pessoa.
O site não conversa com o computador: só abre um link. O plano e a confirmação ficam na janela do gerenciador.

## Regras
R1. Os botões só aparecem com o agente publicado (`app.agente.url` válido no config).
R2. Formato: `specialist-agent://<instalar|remover>?ids=<alvo>,<alvo>`. O site não gera `desligar`.
R3. Alvo é um id de item, `combo:<id do pack>` ou um código `SA-`.
R4. Pack inteiro vai como `combo:<id>`. Lista com mais de 30 ids vai como um código `SA-`.
R5. Remover nunca usa `combo`: sempre a lista de ids.
R6. Depois do clique, o site espera 1500 ms. Se a página perder o foco ou ficar oculta, conta como aberto.
R7. Se nada acontecer, aparece "Não abriu?" com o endereço local: `http://127.0.0.1:<porta>/?instalar=<ids>` ou `?remover=<ids>`.
R8. A porta vem de `app.porta` no config. Padrão: 47821.
R9. O cartão do gerenciador também oferece o endereço local direto: `?instalar=` até 30 ids, `?codigo=SA-...` acima disso.
R10. Enquanto um link está abrindo, os botões ficam desligados.
R11. No celular não há botão: só o aviso de abrir o site no computador.
R12. Onde aparece: gaveta do item, cartão do pack, painel do Meu setup e janela "Como instalar".
R13. Sem o agente publicado, a página inicial mostra o caminho dos scripts e, com a versão 3 no npm, `npx specialist-agent`.
R14. O agente recusa o link inteiro se qualquer parte sair do formato. Essa regra fica em `packages/core/src/link.ts`.

## Arquivos
- `apps/web/src/features/app/protocolo.ts:10` — alvos do link
- `apps/web/src/features/app/protocolo.ts:18` — abrir e detectar pelo foco
- `apps/web/src/features/app/LinksApp.tsx:26` — tentativa e caminho de sempre
- `apps/web/src/features/app/links.ts:7` — endereços locais
- `apps/web/src/features/app/links.ts:21` — agente publicado
- `apps/web/src/features/app/CartaoApp.tsx:40` — cartão do gerenciador
- `packages/core/src/link.ts:38` — leitura do link no agente

## Testes
- `apps/web/test/umclique.test.tsx` — combo, código `SA-`, detecção pelo foco, caminho de sempre
- `apps/web/test/logica.test.ts` — links locais e agente publicado
- `apps/web/test/componentes.test.tsx` — o que aparece com e sem o agente

## Falhas conhecidas
- A detecção pelo foco é uma aproximação: um aviso do navegador que não tira o foco conta como "não abriu".
- O caminho de sempre usa `http://127.0.0.1`. Navegador que bloqueia página https abrindo endereço local não mostra o gerenciador. (suspeita, não testado)
