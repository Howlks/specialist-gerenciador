# Ache o seu pack

> Estado: pronto · Área: site

## O que faz

A pessoa escreve o que quer fazer e o site sugere um pack e alguns itens do catálogo.
É casamento de palavras no navegador. Sem IA, sem custo e sem enviar o texto.

## Regras

R1. Texto com menos de 3 caracteres, sem os espaços das pontas, mostra um aviso e não busca.
R2. O texto é lido sem acento e em minúsculas. Vale em português e em inglês.
R3. Raízes: o texto é cortado em tudo que não é `a-z` nem `0-9` (dígito conta como letra). Entra a palavra com 4 caracteres ou mais, fora a lista `PARAR`. Exceções de 3: `apk`, `api`, `ctf`. Esse limite vale só para as raízes, não para os sinônimos (R5).
R4. Cada raiz é cortada nos 5 primeiros caracteres e conta quando aparece como trecho do texto comparado.
R5. Há uma tabela de sinônimos por categoria (`SIN`) e outra por tema de pack (`TEMA_SIN`). Elas casam por trecho no texto inteiro, sem limite de tamanho: `dev`, `bug`, `app` e `3d` contam. Alguns termos levam espaço para pedir palavra solta, como `' dub '` e `'mod '`.
R6. Pontos do pack: raízes no nome, objetivo e frase (PT e EN) valem 2 por acerto; no nome do tema (PT e EN), 1,5; mais os pontos do tema (R16); raízes nos nomes dos itens, 1; a média dos pontos de categoria dos itens do pack, vezes 1,5.
R7. Só entra pack com 1,5 ponto ou mais. Ganha o de maior pontuação; no empate, o que vem antes no catálogo.
R8. Itens extras: fora do pack escolhido, com 500 estrelas ou mais (`limiteEstrelas` do catálogo) ou do tipo `mod`.
R9. Item que não roda no PC perde 3 pontos. Item com selo `risco` perde 5. Item com veredito `ok` ou `addon` ganha 0,5.
R10. Só entra item com mais de 2 pontos, do maior para o menor; no empate, o de mais estrelas. No máximo 4 itens com pack, 6 sem pack.
R11. Sem pack e sem item, a tela diz que não achou nada.
R12. O resultado abre numa janela com o pedido da pessoa, o cartão do pack e a lista de itens com veredito e selo.
R13. "Plugar" põe os itens sugeridos no setup. É o botão principal só quando não há pack. O pack é plugado pelo próprio cartão.
R14. Quatro ideias prontas preenchem o campo e buscam na hora.
R15. Cada sinônimo de categoria achado soma o peso da categoria: `pixel` 3; `dub` 2,5; `legenda`, `avatar`, `musica`, `jogos`, `local`, `auto` e `docs` 2; `voz`, `img`, `anim` e `mods` 1,5; as outras 1. Várias palavras da mesma categoria somam.
R16. Cada sinônimo de tema achado soma 0,75 ao tema, até 3.
R17. Pontos do item: raízes no nome, nome traduzido, `sub` e `what` (PT e EN) valem 1,5 por acerto; cada categoria do item soma 1,5 vezes os pontos dela (R15).
R18. O nome do item fecha a janela e abre a gaveta dele. Com a janela fechada, o link `assist.again` reabre o último resultado.

## Arquivos

- `apps/web/src/features/achar-pack/achar.ts:10` — tabelas `SIN`, `PESO`, `TEMA_SIN`, `PARAR` e `CURTAS`
- `apps/web/src/features/achar-pack/achar.ts:52` — pontos de categoria e de tema
- `apps/web/src/features/achar-pack/achar.ts:60` — raízes e pontuação de packs e itens
- `apps/web/src/features/achar-pack/CartaoAchar.tsx:23` — resultado: pack, itens e Plugar
- `apps/web/src/features/achar-pack/CartaoAchar.tsx:69` — campo, ideias, aviso e janela

## Testes

- `apps/web/test/logica.test.ts:178` — pack certo nos dois idiomas, itens extras fora do pack e nada quando nada combina
- Sem teste dos pesos, dos desempates nem da janela de resultado.

## Falhas conhecidas

- As tabelas de sinônimos são fixas no código (`apps/web/src/features/achar-pack/achar.ts:10-40`). Tema novo só casa pelo nome (`apps/web/src/features/achar-pack/achar.ts:73`). Categoria nova não casa nem pelo nome: o rótulo da categoria no catálogo nunca é comparado (`apps/web/src/features/achar-pack/achar.ts:54` e `apps/web/src/features/achar-pack/achar.ts:70`). Hoje as 18 categorias e os 7 temas de `catalog/catalog.json` têm entrada nas tabelas.
- Tudo casa por trecho, não por palavra inteira (`apps/web/src/features/achar-pack/achar.ts:54`, `:56` e `:66`). Dá falso positivo: `arte` (img) em "parte", `tema` (mods) em "sistema".
- A regra de pontuação mora em `apps/web/src/features/achar-pack/achar.ts`, não em `packages/core`, como o `AGENTS.md` pede para regra de negócio.
