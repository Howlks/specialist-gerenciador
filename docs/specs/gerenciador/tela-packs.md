# Tela Packs

> Estado: pronto · Área: gerenciador

## O que faz

Mostra os packs do catálogo por tema, com o progresso de cada um neste computador e o botão para instalar o que falta.

## Regras

R1. O topo mostra o total de packs.
R2. Filtro por tema: "todos" e um chip por tema que tenha pelo menos 1 pack, com a contagem. O tema escolhido fica só na memória.
R3. Cartão: tema, marca de uso avançado, nome, chamada (`pitch`), objetivo, itens (com o que já está instalado marcado), barra de progresso e `<instalados>/<total>`.
R4. Itens do pack que não existem no catálogo são ignorados.
R5. Com itens faltando: "Instalar pack" (nenhum instalado) ou "Completar (n)" (alguns instalados). Abre o plano só com o que falta.
R6. Com tudo instalado, mostra "completo" no lugar do botão.
R7. Pack com algum item de selo `risco` mostra o aviso de segurança.
R8. Pack marcado como uso avançado, ou com item marcado, mostra o aviso com o risco do pack e os nomes dos itens marcados.
R9. "Prévia e vídeos" fica fechada. Aberta, mostra a prévia do pack e até 4 vídeos: os do pack, ou o primeiro de cada item (veja `gaveta-e-midia.md`).
R10. Clicar num item do pack abre a gaveta dele.
R11. Não há pack "Pro" nem pack pago nesta tela.

## Arquivos

- `apps/gerenciador/src/interface/src/features/packs/PacksScreen.tsx:24` — o cartão
- `apps/gerenciador/src/interface/src/features/packs/PacksScreen.tsx:66` — a tela e os temas
- `apps/gerenciador/src/interface/src/features/advanced/AdvancedNotice.tsx:38` — aviso de uso avançado no pack
- `packages/core/src/midia.ts:66` — vídeos do pack

## Testes

- `apps/gerenciador/tests/interface/midia.test.tsx` — prévia e vídeos dentro de "Prévia e vídeos".
- `apps/gerenciador/tests/interface/app.test.tsx` — a tela abre com o título.
- O progresso e o "Completar" não têm teste próprio.

## Falhas conhecidas

- Os packs da comunidade (`data/comunidade.json`) não aparecem aqui; só os do catálogo.
- Não há relação entre pack e perfil do controlador de contexto: instalar um pack não liga o perfil do tema.
- O tema escolhido não vai para a URL.
