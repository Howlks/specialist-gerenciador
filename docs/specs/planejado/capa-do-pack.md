# Capa do pack

> Estado: planejado · Área: site e operação

## O que faz

Cada pack oficial pode ter uma capa, como a caixa de uma expansão de jogo. A capa aparece no cartão, na página do pack e na imagem de compartilhamento do link. Pack sem capa usa a capa do tema; tema sem capa usa a imagem padrão.

## Regras

R1. A capa é um arquivo versionado em `apps/web/public/capas/<id>.png`, com 1200 por 630 pixels e até 200 KB. A capa do tema fica em `apps/web/public/capas/tema-<tema>.png`, com as mesmas medidas.
R2. O build para, com a lista de erros, quando: o nome do arquivo não é id de pack nem `tema-<chave de temas>`; a imagem não tem 1200 por 630; passa de 200 KB; ou não é PNG.
R3. Ordem de escolha, na página do pack e no cartão: a capa do pack; senão a do tema; senão `/og.png`. A escolha acontece no build, sem pedido de rede.
R4. A imagem de compartilhamento de `/packs/<id>` é a capa escolhida em R3 (`planejado/pagina-do-pack.md` R11).
R5. No cartão, a capa entra acima do nome, cortada em 16 por 9, com `alt` vazio: o nome do pack já está no título do cartão.
R6. A capa não leva texto que só exista nela: nome, tema e avisos continuam em HTML.
R7. Capa de pack de uso avançado não troca nem esconde a tag e o aviso de risco (`site/packs.md` R14).
R8. O gerenciador usa as mesmas capas, lidas do site pelo endereço de `marca.url`, com a ordem de R3. Sem rede, mostra o cartão sem capa.

## Arquivos

- `apps/web/public/capas/` (novo) — arquivos das capas (R1)
- `scripts/validar.mjs:149` — conferência de nome, medida e tamanho (R2)
- `apps/web/src/features/packs/CartaoPack.tsx:42` — capa no cartão (R3, R5, R7)
- `apps/web/src/app/(site)/layout.tsx:26` — imagem padrão de hoje; a página do pack troca pela capa (R4)
- `apps/gerenciador/src/interface/src/features/packs/` — capa na tela Packs (R8)

## Testes

- `apps/web/test/dados.test.ts` — nome que não é pack nem tema; medida errada; arquivo acima de 200 KB; arquivo que não é PNG (R2).
- `apps/web/test/componentes.test.tsx` — ordem pack, tema e padrão; `alt` vazio; tag de uso avançado com capa (R3, R5, R7).
- `apps/web/test/exportacao.test.ts` — a página de um pack com capa aponta para ela na imagem de compartilhamento (R4).

## Falhas conhecidas

- Hoje todo link do site usa a mesma imagem, `/og.png` (`apps/web/src/app/(site)/layout.tsx:26`), e o cartão do pack não tem imagem.
- Nenhuma capa existe ainda: as 30 e as 7 de tema precisam ser feitas.
- suspeita: ler a medida de um PNG no build pede ler o cabeçalho do arquivo à mão, para não trazer dependência nova.
- Fora desta spec: capa para pack enviado pela comunidade; capa gerada por script.
