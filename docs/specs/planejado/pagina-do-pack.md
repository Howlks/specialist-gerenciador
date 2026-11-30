# Página do pack

> Estado: planejado · Área: site

## O que faz

Cada pack oficial ganha uma página própria, `/packs/<id>`. Ela mostra o que o pack instala e até quatro abas a mais: segurança, aprender, comunidade e ajuda. Só aparece a aba que tem conteúdo. O código de setup de uma pessoa abre em outra página (`planejado/pack-compartilhado.md`).

## Regras

R1. Rota estática `/packs/<id>` para cada pack de `catalog/catalog.json`, gerada por `generateStaticParams`. Id fora do catálogo cai no `404.html`. O export sai como `packs/<id>.html` e `packs/<id>/index.html`. Muda `site/rotas-e-exportacao.md` R1 e R7.
R2. Aba "Instalar", sempre a primeira: tema, nome, frase, objetivo, itens com tipo e nível, veredito do PC, avisos, prévia, vídeos e ações. Os dados e as ações são os do cartão (`site/packs.md` R8 a R14 e R16), sem regra nova de instalação.
R3. Aba "Segurança": uma linha por item, com o selo efetivo (`seg.revisado.nivel`, senão `seg.nivel`), a data de `seg.verificadoEm`, o commit quando há e a contagem de achados por nível. Item que a leitura diária não cobre aparece como "não lido" (`operacao/seguranca-do-catalogo.md` R4 e R13). Cada linha abre a gaveta do item.
R4. Aba "Aprender": os vídeos do pack (`videosDoPack`, no máximo 4) e os cursos de `catalog/cursos.json` que citam o pack no campo `packs[]`. Sem vídeo e sem curso, a aba não existe.
R5. `data/cursos.json` ganha o campo opcional `packs[]` em cada curso, com ids de packs. `validarCursos` recusa id que não é de pack do catálogo e id repetido.
R6. Aba "Comunidade": os packs aprovados de `data/comunidade.json` que contêm todos os itens deste pack, do mais novo ao mais antigo, até 6, e o botão de enviar (`site/comunidade.md`). Sem nenhum, a aba mostra só o botão.
R7. Aba "Ajuda": existe só quando `data/config.json` traz `ajuda.url` com endereço https. Mostra um texto fixo e o link. Campo vazio ou inválido esconde a aba, como os recursos de `operacao/travas-e-segredos.md` R15.
R8. A aba aberta fica em `?aba=` (`instalar`, `seguranca`, `aprender`, `comunidade`, `ajuda`). Valor desconhecido, ou de aba sem conteúdo, abre "Instalar". Trocar de aba usa `history.replaceState`, sem recarregar.
R9. As abas são um `tablist`: as setas trocam de aba, `Tab` entra no painel, e cada painel leva o nome da aba como nome acessível.
R10. O cartão do pack ganha o link "Ver o pack" para `/packs/<id>`, em `/packs` e na página inicial. `?pack=<id>` continua rolando até o cartão (`site/packs.md` R15).
R11. Título, descrição e link canônico saem do nome e da frase do pack, em português e em inglês (`site/seo.md`). A imagem de compartilhamento é a capa de `planejado/capa-do-pack.md`; sem capa, `/og.png`.
R12. O sitemap ganha uma entrada por pack. Todo texto novo existe em português e inglês e não usa "seguro", "segura", "safe" nem "secure".

## Arquivos

- `apps/web/src/app/(site)/packs/[id]/page.tsx` (novo) — rota, `generateStaticParams` e metadados (R1, R11)
- `apps/web/src/features/packs/PaginaPack.tsx` e `AbasPack.tsx` (novos) — abas, `?aba=` e teclado (R2 a R9)
- `apps/web/src/features/packs/CartaoPack.tsx:42` — link "Ver o pack" (R10)
- `packages/core/src/midia.ts:66` — `videosDoPack` (R4)
- `scripts/cursos.mjs:29` e `:57` — `packs[]` na validação e no arquivo público (R5)
- `apps/web/src/lib/config.ts:44` — `ajuda.url` na configuração pública (R7)
- `apps/web/src/features/arquivos/publicos.ts:22` — sitemap; `apps/web/src/lib/i18n/textos/packs.ts` — textos (R12)
- `apps/web/scripts/pos-build.mjs:32` — conferência do export com a pasta `packs/` (R1)

## Testes

- `apps/web/test/pagina-pack.test.tsx` (novo) — aba que some sem conteúdo; `?aba=` desconhecida; selo efetivo e "não lido"; cursos por `packs[]`; variações da comunidade até 6; `ajuda.url` vazio e sem https; teclado nas abas; textos sem as palavras de R12 (R2 a R9, R12).
- `apps/web/test/exportacao.test.ts` — `packs/<id>.html` e `packs/<id>/index.html` para todo pack (R1).
- `apps/web/test/legal.test.ts:89` — sitemap com os packs (R12). `apps/web/test/dados.test.ts` — `packs[]` com id inexistente ou repetido para o build (R5).

## Falhas conhecidas

- Hoje não existe página por pack: o pack só aparece como cartão (`apps/web/src/features/packs/CartaoPack.tsx:42`), e `?pack=<id>` só rola até ele (`apps/web/src/features/layout/EfeitosDeUrl.tsx:51`).
- `data/cursos.json` não liga curso a pack (`scripts/cursos.mjs:29`).
- suspeita: com `trailingSlash: false`, `packs.html` e a pasta `packs/` passam a existir juntos; a cópia de `apps/web/scripts/pos-build.mjs:32` foi escrita para um nível só.
- Fora desta spec: página para pack enviado pela comunidade; comentários por pack; as mesmas abas na tela Packs do gerenciador (`gerenciador/tela-packs.md`).
