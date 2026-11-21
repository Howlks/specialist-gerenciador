# SEO (título, canonical, sitemap)

> Estado: parcial · Área: site

## O que faz
Metadados para buscadores e redes sociais: título, descrição, canonical, idiomas alternativos, Open Graph, dados estruturados, sitemap e robots.

## Regras
R1. O título padrão é o nome da marca. Cada página usa `<página> · <marca>`.
R2. A descrição é o slogan de `marca.slogan`.
R3. Open Graph: tipo `website`, imagem `/og.png`, locale `pt_BR` com alternativo `en_US`. Twitter com cartão grande.
R4. Dados estruturados `WebApplication` em JSON-LD: nome, descrição, URL, categoria, sistemas, idiomas e preço 0.
R5. O JSON-LD escapa `<` para não fechar a tag de script.
R6. Idiomas alternativos das páginas do site: `/?lang=pt`, `/?lang=en` e `/` como `x-default`.
R7. Sem `marca.url` no config, não saem `metadataBase`, canonical nem alternativos.
R8. `sitemap.xml`: `/`, `/?lang=pt`, `/?lang=en`, as rotas `/explorar`, `/packs`, `/setup`, `/como-funciona`, `/apoie`, `/selo` e as oito páginas legais.
R9. Cada entrada do sitemap leva os alternativos `pt-BR`, `en` e `x-default`, e `lastmod` igual a `atualizadoEm` do catálogo.
R10. `robots.txt` libera tudo e aponta para o sitemap.
R11. As páginas legais têm canonical e alternativos próprios (ver [paginas-legais.md](paginas-legais.md)).
R12. A página de manutenção sai com `noindex`.
R13. Estatísticas de visita: só o Cloudflare Web Analytics, sem cookie, e só com nome e token no config.

## Arquivos
- `apps/web/src/app/(site)/layout.tsx:15` — metadados do site
- `apps/web/src/app/(site)/layout.tsx:44` — JSON-LD
- `apps/web/src/features/arquivos/publicos.ts:19` — sitemap
- `apps/web/src/features/arquivos/publicos.ts:6` — robots
- `apps/web/src/features/analytics/Analytics.tsx` — estatísticas

## Testes
- `apps/web/test/legal.test.ts` — sitemap, robots e CNAME
- `apps/web/test/exportacao.test.ts` — idioma, alternativos e JSON-LD no início
- `apps/web/test/selo.test.tsx` — `/selo` no sitemap

## Falhas conhecidas
- Todas as páginas do grupo `(site)` saem com `canonical: '/'` e os alternativos do início. `/explorar`, `/packs` e as outras dizem ao buscador que a página certa é a inicial. `apps/web/src/app/(site)/layout.tsx:19`
- `og:url` também é `/` em todas as páginas do grupo. `apps/web/src/app/(site)/layout.tsx:25`
- Não há página por item nem por pack: o catálogo inteiro vive em `/explorar` e `/packs`, sem endereço indexável para cada um.
- O HTML sai só em português. A versão em inglês depende de JavaScript.
