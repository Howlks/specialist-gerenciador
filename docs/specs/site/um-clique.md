# Um clique (links `specialist-agent://`)

> Estado: parcial · Área: site

## O que faz

Os botões "Instalar" e "Remover" do site abrem o gerenciador no computador da pessoa.
O site não conversa com o computador: só abre um link. O plano e a confirmação ficam na janela do gerenciador.

## Regras

R1. Os botões só aparecem com o agente publicado. The config only accepts an `app.agente.url` from a Release of `Howlks/specialist-gerenciador` or of `HerbertJulio/specialist-agent` (the old name, owner transition) ending in `.tgz`, with a 64-hex `sha256` (the rule of `operacao/cadeia-de-suprimentos.md` R4). `Howlks/specialist-agent` is another repository and is refused. Otherwise the url is empty and there is no agent.
R2. Formato: `specialist-agent://<instalar|remover>?ids=<alvo>,<alvo>`. O site não gera `desligar`.
R3. Alvo é um id de item, `combo:<id do pack>` ou um código `SA-`.
R4. Pack inteiro vai como `combo:<id>`. Lista com mais de 30 ids vai como um código `SA-`, em Instalar e em Remover.
R5. Remover nunca usa `combo`: leva os ids, ou o código `SA-` acima de 30 ids (R4).
R6. O site espera 1500 ms. Se a página perder o foco ou ficar oculta, conta como aberto.
R7. Se nada acontecer, aparece "Não abriu?" com o endereço local: `http://127.0.0.1:<porta>/?instalar=<ids>` com a lista inteira, mesmo acima de 30 ids, ou `?remover=<ids>`.
R8. A porta vem de `app.porta` no config. Vazio, zero ou não número vira 47821. Não há conferência de faixa.
R9. O cartão do gerenciador também oferece o endereço local direto: `?instalar=` até 30 ids, `?codigo=<prefixo>-...` acima disso, e só o endereço do gerenciador sem itens.
R10. Enquanto um link está abrindo, os botões ficam desligados.
R11. No celular não há botão Instalar nem Remover: só o aviso de abrir o site no computador. Hoje só vale no cartão do gerenciador (veja "Falhas conhecidas").
R12. Gaveta do item: "Instalar com um clique" e "Remover" do item, sempre os dois, esteja o item instalado ou não.
R13. Sem o agente publicado, a página inicial mostra o caminho dos scripts e, com a versão 3 no npm, `npx specialist-agent`.
R14. O agente recusa o link inteiro se qualquer parte sair do formato. Limites e formato aceito: `docs/specs/nucleo/links-specialist-agent.md`.
R15. Cartão do pack: nada instalado, Instalar leva `combo:<id do pack>`. Parte instalada, Instalar leva os que faltam e Remover leva os instalados. Tudo instalado, só Remover.
R16. Painel do Meu setup: o cartão do gerenciador com os itens a instalar. Tem Instalar e o link "Abrir com o gerenciador", sem Remover.
R17. Janela "Como instalar" e Meu setup vazio: o cartão do gerenciador sem itens. Não há Instalar nem Remover, só o link para o endereço do gerenciador.
R18. Gaveta e cartão do pack sempre mostram o botão "Como instalar", que abre essa janela.
R19. O código do link usa sempre o prefixo `SA-` do núcleo. O `?codigo=` do cartão (R9) usa o prefixo `marca.prefixoCodigo` do config, padrão `SA`.
R20. Com o agente publicado, a página inicial mostra o comando de instalação e o botão "Abrir o gerenciador". No celular, esse botão some.

## Arquivos

- `apps/web/src/features/app/protocolo.ts:10` — alvos do link; `:18` abrir e detectar pelo foco
- `apps/web/src/features/app/LinksApp.tsx:26` — tentativa e caminho de sempre; `:55` botões da gaveta e do pack
- `apps/web/src/features/app/links.ts:7` — endereços locais; `:21` agente publicado
- `apps/web/src/lib/config.ts:37` — url do agente aceita; `:61` porta
- `apps/web/src/features/app/CartaoApp.tsx:16` — cartão do gerenciador e aviso do celular (`:46`)
- `apps/web/src/features/packs/CartaoPack.tsx:127` — botões do pack
- `apps/web/src/features/gaveta/GavetaItem.tsx:88` — botões do item
- `apps/web/src/features/inicio/CartaoInstalar.tsx:13` — cartão da página inicial
- `packages/core/src/link.ts:38` — leitura do link no agente

## Testes

- `apps/web/test/umclique.test.tsx` — combo, código `SA-` em Instalar, detecção pelo foco, "Não abriu?" de Remover
- `apps/web/test/logica.test.ts` — endereços locais e agente publicado
- `apps/web/test/dados.test.ts:61` — Release URLs of `Howlks/specialist-gerenciador` and `HerbertJulio/specialist-agent` accepted by the config
- `apps/web/test/package-url-allowlist.test.ts` — R1: accepted and refused URLs, the same cases as the other copies of the rule
- `apps/web/test/componentes.test.tsx:136` — página inicial com e sem o agente (só `CartaoInstalar`, `FaixaApp` e `Terminal`)
- Sem teste: botões de `LinksApp` e `CartaoApp` com e sem agente, celular, onde aparece (R11, R12, R15 a R18), Remover sem `combo` (R5).

## Falhas conhecidas

- R11 não vale na gaveta nem no cartão do pack: `LinksApp` não confere o celular. `apps/web/src/features/gaveta/GavetaItem.tsx:88` e `apps/web/src/features/packs/CartaoPack.tsx:127` só olham `useTemApp`; `useNoCelular` (`apps/web/src/features/app/useTemApp.ts:20`) não é usado ali. No celular, aparecem Instalar e Remover, e o "Não abriu?" aponta para o 127.0.0.1 do celular.
- A porta não é conferida: `-1` ou `70000` passam e geram um endereço local inválido (`apps/web/src/lib/config.ts:61`).
- suspeita: com `marca.prefixoCodigo` diferente de `SA`, o `?codigo=` do cartão sai com outro prefixo (`apps/web/src/features/app/CartaoApp.tsx:20`), e o núcleo só lê `SA-` (`packages/core/src/link.ts:31`). Não conferi o que o gerenciador aceita em `?codigo=`.
- A detecção pelo foco é uma aproximação: um aviso do navegador que não tira o foco conta como "não abriu" (`apps/web/src/features/app/protocolo.ts:25`).
- suspeita: o caminho de sempre usa `http://127.0.0.1`. Navegador que bloqueia página https abrindo endereço local não mostra o gerenciador. Não testado.
