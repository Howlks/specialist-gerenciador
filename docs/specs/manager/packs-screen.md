# Tela Packs

> Estado: pronto · Área: gerenciador

## O que faz

Mostra os packs do catálogo por tema, com o progresso de cada um neste computador e o botão para instalar o que falta.

## Regras

R1. O topo mostra o total de packs.
R2. Filtro por tema: "todos" e um chip por tema de `catalog.temas` que tenha pelo menos 1 pack, com a contagem. Pack de tema fora de `catalog.temas` não ganha chip e só aparece em "todos". O tema escolhido fica no store em memória: continua igual ao trocar de tela e volta a "todos" ao recarregar.
R3. Cartão: tema, marca "Uso avançado", nome, chamada (`pitch`), objetivo, itens (com o que já está instalado marcado), barra de progresso e "`<instalados>` de `<total>` instalados".
R4. Itens do pack que não existem no catálogo são ignorados na contagem, na lista, no plano e nos vídeos.
R5. Com itens faltando: "Instalar o pack" (nenhum instalado) ou "Instalar o que falta (n)" (algum instalado). O botão abre o plano só com os itens que faltam.
R6. Com tudo instalado, mostra "Pack completo" no lugar do botão.
R7. Pack com algum item de selo `risco` mostra o aviso de segurança.
R8. A marca "Uso avançado" e o aviso aparecem quando o pack tem `avancado` ou algum item tem `avancado` próprio. O aviso mostra o risco do pack (se ele for marcado) e os nomes dos itens marcados. Item que só conta como avançado por estar só em packs avançados (`isAdvancedItem`) não entra nesta conta.
R9. "Prévia e vídeos" fica fechada. Aberta, mostra a prévia do pack; sem prévia, mostra "Ainda sem prévia" e o resumo: quantos itens, os nomes e o objetivo.
R10. Clicar num item do pack abre a gaveta dele.
R11. Não há pack "Pro" nem pack pago nesta tela.
R12. Vídeos, até 4: se o pack tem `videos`, só os válidos dele; senão, o primeiro vídeo válido de cada item, sem repetir endereço. Os do idioma da janela vêm primeiro (veja `drawer-and-media.md`).
R13. Pack com todos os itens fora do catálogo mostra "0 de 0 instalados", barra em 0% e "Pack completo".

## Arquivos

- `apps/gerenciador/src/interface/src/features/packs/PacksScreen.tsx:24` — o cartão, o progresso e o botão
- `apps/gerenciador/src/interface/src/features/packs/PacksScreen.tsx:66` — a tela e os chips de tema
- `apps/gerenciador/src/interface/src/features/advanced/AdvancedNotice.tsx:38` — aviso de uso avançado no pack
- `apps/gerenciador/src/interface/src/features/midia/Midia.tsx:13` — prévia ou resumo
- `packages/core/src/midia.ts:59` — ordem e escolha dos vídeos do pack
- `apps/gerenciador/src/interface/src/state/store.ts:152` — filtro de tema em memória
- `apps/gerenciador/src/interface/src/i18n/pt/base.ts:151` — textos do botão e do progresso

## Testes

- `apps/gerenciador/tests/interface/midia.test.tsx` — prévia e vídeos dos itens dentro de "Prévia e vídeos".
- `apps/gerenciador/tests/interface/app.test.tsx` — a tela abre com o título.
- O filtro, o progresso, os botões e o aviso de uso avançado não têm teste próprio.

## Falhas conhecidas

- Os packs da comunidade (`data/comunidade.json`) não aparecem aqui; só os do catálogo.
- Não há relação entre pack e perfil do controlador de contexto: instalar um pack não liga o perfil do tema.
- O tema escolhido não vai para a URL.
- suspeita: pack sem nenhum item no catálogo aparece como "Pack completo" com "0 de 0" (`apps/gerenciador/src/interface/src/features/packs/PacksScreen.tsx:28`, `:54`).
- suspeita: pack com `videos` próprios todos inválidos mostra 0 vídeos e não usa os vídeos dos itens (`packages/core/src/midia.ts:67`).
- suspeita: pack de tema que falta em `catalog.temas` fica sem chip e some ao filtrar (`apps/gerenciador/src/interface/src/features/packs/PacksScreen.tsx:75`).
