# SEO (título, canonical, sitemap)

> Estado: parcial · Área: site

## O que faz
Metadados para buscadores e redes sociais: título, descrição, canonical, idiomas alternativos, Open Graph, dados estruturados, sitemap e robots.

## Regras
R1. O título padrão é o nome da marca. Cada página usa `<página> · <marca>`.
R2. A descrição das páginas do grupo `(site)` é o slogan de `marca.slogan`.
R3. Open Graph do grupo `(site)`: tipo `website`, `siteName` e `title` iguais a `marca.nome` em todas as páginas, descrição igual ao slogan, imagem `/og.png`, locale `pt_BR` com alternativo `en_US`. Twitter com cartão `summary_large_image`.
R4. Dados estruturados `WebApplication` em JSON-LD: nome e descrição da marca, URL (só com `marca.url`), `applicationCategory` `DeveloperApplication`, `operatingSystem` `Windows, macOS, Linux`, `inLanguage` `pt-BR` e `en`, e oferta com `price` `0` e `priceCurrency` `BRL`.
R5. O JSON-LD escapa `<` para não fechar a tag de script.
R6. Idiomas alternativos das páginas do site: `/?lang=pt`, `/?lang=en` e `/` como `x-default`.
R7. Sem `marca.url` no config, não saem `metadataBase`, canonical nem alternativos.
R8. `sitemap.xml`: `/`, `/?lang=pt`, `/?lang=en`, as rotas `/explorar`, `/packs`, `/setup`, `/como-funciona`, `/apoie`, `/selo` e as oito páginas legais (quatro em cada idioma).
R9. Cada entrada do sitemap leva `lastmod` igual a `atualizadoEm` do catálogo e os alternativos `pt-BR`, `en` e `x-default`. No início são `/?lang=pt`, `/?lang=en` e `/`. Em cada rota são `<rota>?lang=pt`, `<rota>?lang=en` e `<rota>`. Nas legais são a página em português, a página em inglês e, como `x-default`, a página em português.
R10. Com `marca.url`, o `robots.txt` é `User-agent: *`, `Allow: /` e `Sitemap: <url>/sitemap.xml`. Sem `marca.url`, sai sem a linha `Sitemap`.
R11. As páginas legais têm canonical e alternativos próprios (ver [legal-pages.md](legal-pages.md)). O título é `<título da página> · <marca>` e a descrição vem do gerador da página, não do slogan.
R12. A página de manutenção sai com `noindex`. O `robots.txt` e o `sitemap.xml` não mudam (ver [maintenance-mode.md](maintenance-mode.md)).
R13. Estatísticas de visita: só o Cloudflare Web Analytics, sem cookie, só no grupo `(site)`. O script só sai com o token preenchido e com o nome do serviço contendo `cloudflare`, sem diferenciar maiúsculas.
R14. Sem `marca.url`, o `sitemap.xml` sai vazio.
R15. As páginas legais não têm Open Graph, Twitter, JSON-LD nem estatísticas de visita.
R16. A página 404 só tem título, fixo no código: `Página não encontrada · Page not found · Specialist Agent`. Não tem descrição, canonical, alternativos nem Open Graph.

## Arquivos
- `apps/web/src/app/(site)/layout.tsx:15` — metadados do site; JSON-LD na linha 44
- `apps/web/src/features/arquivos/publicos.ts:19` — sitemap; robots na linha 6
- `apps/web/src/app/sitemap.xml/route.ts` e `apps/web/src/app/robots.txt/route.ts` — servem os dois arquivos com `marca.url` e `atualizadoEm`
- `apps/web/src/features/legal/PaginaLegal.tsx:27` — metadados das páginas legais
- `apps/web/src/features/legal/RaizLegal.tsx` — raiz das legais, sem Open Graph, JSON-LD nem estatísticas
- `apps/web/src/features/analytics/Analytics.tsx:6` — estatísticas
- `apps/web/src/app/global-not-found.tsx:8` — título da 404
- `scripts/manutencao.mjs:30` — `noindex` da página de manutenção

## Testes
- `apps/web/test/legal.test.ts` — sitemap, robots e CNAME
- `apps/web/test/exportacao.test.ts` — idioma, alternativos e JSON-LD no início; `hreflang` das legais. Só roda com `apps/web/out` montado (`skipIf`, linha 12): sem build, R6 e R11 ficam sem prova.
- `apps/web/test/selo.test.tsx` — `/selo` no sitemap
- Sem teste para R4, R5, R12, R13, R14, R15 e R16.

## Falhas conhecidas
- Todas as páginas do grupo `(site)` saem com `canonical: '/'` e os alternativos do início. `/explorar`, `/packs` e as outras dizem ao buscador que a página certa é a inicial. `apps/web/src/app/(site)/layout.tsx:19`
- `og:url` também é `/` e `og:title` é sempre o nome da marca em todas as páginas do grupo. `apps/web/src/app/(site)/layout.tsx:23` e `:25`
- O sitemap e o HTML se contradizem: o sitemap dá a `/explorar` os alternativos `/explorar?lang=pt` e `/explorar?lang=en` (`apps/web/src/features/arquivos/publicos.ts:25`), e o HTML da mesma página diz `/?lang=pt` e `/?lang=en` (`apps/web/src/app/(site)/layout.tsx:19`).
- No modo manutenção, o `robots.txt` continua liberando tudo e o `sitemap.xml` continua listando páginas que agora saem com `noindex`. O script só troca os `.html`. `scripts/manutencao.mjs:67`
- O título da 404 tem o nome `Specialist Agent` escrito no código, fora de `marca.nome`. `apps/web/src/app/global-not-found.tsx:8`
- Não há página por item nem por pack: o catálogo inteiro vive em `/explorar` e `/packs`, sem endereço indexável para cada um.
- O HTML sai só em português. A versão em inglês depende de JavaScript.
