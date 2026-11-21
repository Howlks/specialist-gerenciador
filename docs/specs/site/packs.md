# Packs

> Estado: pronto · Área: site

## O que faz
Mostra os packs oficiais por tema, com a mesma busca e os mesmos filtros do Explorar.
A página também recebe um código de setup e mostra a vitrine da comunidade.

## Regras
R1. Sem filtro e sem tema: packs agrupados por tema, na ordem do catálogo.
R2. Com filtro, busca, ordem ou tema: uma grade só, na ordem pedida.
R3. O filtro dos packs fica só na URL. Não é salvo no navegador.
R4. Os atributos de um pack são a soma dos itens dele. Pack não tem limite de estrelas.
R5. A ordem `novos` e a marca "projetos novos" não existem nos packs.
R6. O tema escolhido fica em `tema` no estado local. A página inicial usa o mesmo tema.
R7. Os chips de tema mostram a contagem dos packs que passam nos filtros.
R8. Cartão do pack: tema, nome, frase, objetivo, itens, veredito do PC, avisos, prévia, vídeos e ações.
R9. Veredito do pack: o pior entre os itens. Complemento do Claude conta como ok.
R10. Item marcado "Já tenho" aparece como instalado. Com algum instalado, aparece a barra de progresso.
R11. Botão principal: põe no setup só os itens que faltam. Com tudo instalado, vira "Tudo instalado".
R12. Com o agente publicado, aparecem os links de um clique (ver [um-clique.md](um-clique.md)). O link leva `combo:<id>` só quando nenhum item está instalado.
R13. Pack com item de selo `risco` mostra aviso com o nome de cada um.
R14. Pack ou item de uso avançado mostra a tag e o aviso de risco.
R15. `?pack=<id>` rola até o cartão `#pack-<id>`.
R16. Vídeos do pack: os do pack ou, sem nenhum, o primeiro de cada item. No máximo 4.

## Arquivos
- `apps/web/src/features/packs/Packs.tsx:50` — lista, filtros e tema
- `apps/web/src/features/packs/CartaoPack.tsx:42` — cartão
- `apps/web/src/features/packs/TemaChips.tsx:17` — tema no estado local
- `apps/web/src/features/avancado/AvisoAvancado.tsx` — aviso de uso avançado
- `apps/web/src/features/layout/EfeitosDeUrl.tsx:51` — `?pack=`
- `packages/core/src/midia.ts:66` — vídeos do pack

## Testes
- `apps/web/test/explorar.test.tsx` — busca e filtros dos packs na URL
- `apps/web/test/componentes.test.tsx` — avisos de uso avançado
- `apps/web/test/regressoes.test.tsx` — níveis de título dos cartões
- `apps/web/test/midia.test.tsx` — prévia e vídeos no cartão

## Falhas conhecidas
- O tema não vai para a URL: o link copiado abre sem o tema. `apps/web/src/features/packs/TemaChips.tsx:17`
- A página legal de segurança diz que item em risco "sai dos packs prontos". Não há código que tire: o cartão só avisa. `apps/web/src/features/legal/seguranca.ts:98`
