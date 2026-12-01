# Packs

> Estado: pronto · Área: site

## O que faz
Mostra os packs oficiais por tema, com a mesma busca e os mesmos filtros do Explorar.
A página também recebe um código de setup ([setup-code-and-sharing.md](setup-code-and-sharing.md)) e mostra a vitrine da comunidade ([community.md](community.md)).

## Regras
R1. Sem filtro, busca, ordem e tema: packs agrupados por tema, com os grupos na ordem de `TEMAS` e sem grupo vazio. Dentro do tema, por estrelas somadas, porque sem busca a ordem `relevancia` empata. Pack sem tema conhecido sai numa grade sem título, no fim.
R2. Com filtro, busca, ordem ou tema: uma grade só, na ordem pedida.
R3. O filtro dos packs fica só na URL. Não é salvo no navegador.
R4. Atributos do pack vêm dos itens. Tipo, IA, uso, categoria, ambiente, licença, mídia e linguagem juntam os valores. Sistema e placa ficam com o que todos os itens aceitam. Segurança e acesso ficam com o pior item. Estrelas, contribuidores e tamanho somam. Atualizado e criado ficam com o maior. Vídeos e prévia do próprio pack contam na mídia. Pack não tem limite de estrelas.
R5. A tela dos packs não oferece a ordem `novos` nem a caixa "projetos novos".
R6. O tema escolhido fica em `tema` no estado local. A página inicial usa o mesmo tema.
R7. Os chips de tema mostram a contagem dos packs que passam nos filtros.
R8. Cartão do pack: tema, nome, frase, objetivo, itens, veredito do PC, avisos, prévia, vídeos e ações.
R9. Veredito do pack: o pior entre os itens. Complemento do Claude conta como ok.
R10. Item marcado "Já tenho" aparece como instalado. Com algum instalado, aparece a barra de progresso.
R11. Botão principal: põe no setup só os itens que faltam. Sem nada instalado diz "Plugar pack"; com parte instalada, "Plugar os N que faltam"; com tudo instalado, vira "Tudo instalado".
R12. Com o agente publicado, aparecem os links de um clique (ver [one-click.md](one-click.md)). O link leva `combo:<id>` só quando nenhum item está instalado. Com algum instalado, aparece também o link Remover, só com os instalados.
R13. Pack com item de selo `risco` mostra aviso com o nome de cada um.
R14. Pack ou item de uso avançado mostra a tag e o aviso de risco.
R15. `?pack=<id>` de um pack que existe rola até o cartão `#pack-<id>`, 300 ms depois de abrir, em qualquer página.
R16. Vídeos do pack: os do pack ou, sem nenhum, o primeiro de cada item. No máximo 4.
R17. A busca acha pelo nome e id do pack (peso 3), pelo tema e pelos nomes e tags dos itens (peso 2), e pelo objetivo e frase (peso 1).
R18. "Limpar" apaga a busca e os filtros e mantém a ordem. Aparece com filtro ou busca. "Copiar filtro" aparece com filtro, busca ou ordem.
R19. A contagem de packs é lida ao vivo. Lista vazia mostra "nenhum" com "Limpar".
R20. O painel de filtros começa fechado em tela pequena e aberto nas outras.
R21. Tema conhecido ganha a tag do tema. Pack com `house` ganha a tag "Pack da casa". Item que já está no setup ganha outra cor e o texto oculto "No seu setup".
R22. No build, item com nível `risco` (a revisão da curadoria vale por cima) e sem `avancado` vira avançado, com aviso de risco em pt e en.
R23. No build, pack sem `avancado` perde os itens em risco. Pack avançado, ou que ficaria sem nenhum item, sai igual.

## Arquivos
- `apps/web/src/features/packs/Packs.tsx:50` — lista, filtros e tema
- `apps/web/src/features/packs/CartaoPack.tsx:42` — cartão
- `apps/web/src/features/packs/TemaChips.tsx:17` — tema no estado local
- `apps/web/src/features/explorar/useFiltros.ts:25` — filtro na URL e "Limpar"
- `packages/core/src/filtros.ts:217` — atributos do pack; `:476` ordem
- `apps/web/src/features/avancado/AvisoAvancado.tsx` — aviso de uso avançado
- `apps/web/src/features/layout/EfeitosDeUrl.tsx:51` — `?pack=`
- `packages/core/src/midia.ts:66` — vídeos do pack
- `scripts/catalogo-publico.mjs:29` — risco vira avançado e sai dos packs comuns

## Testes
- `apps/web/test/explorar.test.tsx` — busca e filtros dos packs na URL
- `packages/core/test/filtros.test.ts:65` — atributos do pack
- `tests/test-seguranca.mjs:104` — item em risco vira avançado e sai do pack comum
- `apps/web/test/componentes.test.tsx` — avisos de uso avançado
- `apps/web/test/regressoes.test.tsx` — níveis de título dos cartões
- `apps/web/test/midia.test.tsx` — prévia e vídeos no cartão

## Falhas conhecidas
- O tema não vai para a URL: o link copiado abre sem o tema. `apps/web/src/features/packs/TemaChips.tsx:17` grava só no estado, e `packages/core/src/filtros.ts:554` não tem a chave `tema`.
- `?ordem=novos` entra pela URL (`packages/core/src/filtros.ts:592`) e ordena por data de criação, mas o select não tem essa opção (`apps/web/src/features/packs/Packs.tsx:77`).
- `?novos=1` entra pela URL (`packages/core/src/filtros.ts:590`) e conta como filtro ativo (`:526`): desfaz o agrupamento sem mudar a lista. A caixa está escondida (`apps/web/src/features/explorar/PainelFiltros.tsx:168`); só "Limpar" desliga.
