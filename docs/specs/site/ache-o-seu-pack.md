# Ache o seu pack

> Estado: pronto · Área: site

## O que faz
A pessoa escreve o que quer fazer e o site sugere um pack e alguns itens do catálogo.
É casamento de palavras no navegador. Sem IA, sem custo e sem enviar o texto.

## Regras
R1. Texto com menos de 3 caracteres mostra aviso e não busca.
R2. O texto é lido sem acento e em minúsculas. Vale em português e em inglês.
R3. Palavras contam com 4 letras ou mais, fora uma lista de palavras vazias. Exceções de 3 letras: `apk`, `api`, `ctf`.
R4. Cada palavra é reduzida aos 5 primeiros caracteres antes de comparar.
R5. Há uma tabela de sinônimos por categoria e outra por tema de pack.
R6. Pontos do pack: nome, objetivo e frase valem 2 por acerto; nome do tema, 1,5; sinônimos do tema, até 3; nomes dos itens, 1; categorias dos itens, 1,5 pela média.
R7. Só entra pack com 1,5 ponto ou mais. Ganha o de maior pontuação.
R8. Itens extras: fora do pack escolhido, com 500 estrelas ou mais, ou do tipo `mod`.
R9. Item que não roda no PC perde 3 pontos. Item com selo `risco` perde 5. Item que roda ganha 0,5.
R10. Só entra item com mais de 2 pontos. No máximo 4 itens com pack, 6 sem pack.
R11. Sem pack e sem item, a tela diz que não achou nada.
R12. O resultado abre numa janela, com o cartão do pack e a lista de itens com veredito e selo.
R13. "Plugar" põe os itens sugeridos no setup. O pack é plugado pelo próprio cartão.
R14. Quatro ideias prontas preenchem o campo e buscam na hora.

## Arquivos
- `apps/web/src/features/achar-pack/achar.ts:60` — pontuação
- `apps/web/src/features/achar-pack/achar.ts:63` — palavras e raízes
- `apps/web/src/features/achar-pack/CartaoAchar.tsx:79` — campo, janela e ações

## Testes
- `apps/web/test/logica.test.ts` — pack certo nos dois idiomas, itens extras e nada quando nada combina
- Sem teste da janela de resultado.

## Falhas conhecidas
- As tabelas de sinônimos são fixas no código. Categoria ou tema novo no catálogo só casa pelo nome.
