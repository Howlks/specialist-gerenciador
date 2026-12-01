# Rotas e exportação estática

> Estado: pronto · Área: site

## O que faz

O site é um export estático do Next (`output: 'export'`), servido pelo GitHub Pages.
Além das páginas, o build gera os arquivos que o CLI, o gerenciador e os instaladores leem.
O componente que leva os links antigos com hash também lê `?setup=`, `?item=` e `?pack=`. As regras deles estão em [setup-code-and-sharing.md](setup-code-and-sharing.md), [item-drawer.md](item-drawer.md) e [packs.md](packs.md). A publicação está em [site-publishing-and-maintenance.md](../operations/site-publishing-and-maintenance.md).

## Regras

R1. Páginas do grupo `(site)`: `/`, `/explorar`, `/packs`, `/setup`, `/como-funciona`, `/apoie`, `/selo`.
R2. Páginas legais em dois grupos, cada um com o seu `<html lang>`: `/termos`, `/privacidade`, `/transparencia`, `/seguranca` e `/terms`, `/privacy`, `/transparency`, `/security`.
R3. Arquivos gerados por rota estática: `/catalog.json`, `/app.json`, `/cursos.json`, `/CNAME`, `/robots.txt`, `/sitemap.xml`, `/.well-known/security.txt`.
R4. `/catalog.json` é igual a `catalog/catalog.json`. `/app.json` é igual a `catalog/app.json`.
R5. `CNAME` sai vazio em `*.github.io`, `localhost` e `127.0.0.1`.
R6. Antes do build, `preparar.mjs` copia os logos e para se faltar em `catalog/` um destes: `catalog.json`, `app.json`, `cursos.json`, `npm.json`. O `npm.json` não sai por rota nenhuma.
R7. Depois do build, `pos-build.mjs` copia cada `<rota>.html` para `<rota>/index.html` quando a pasta existe.
R8. `pos-build.mjs` também copia os dados de navegação em pastas `__next.<x>/` para o nome com pontos. Só o build no Windows cria essas pastas.
R9. O build para se faltar um destes: `.nojekyll`, `index.html`, `404.html`, `catalog.json`, `app.json`, `cursos.json`, `termos.html`, `terms.html`, `.well-known/security.txt`, `robots.txt`.
R10. Endereço que não existe cai no `404.html`, com texto em português e em inglês.
R11. Links antigos com hash levam à página nova e mantêm a query: `#inicio` e `#cursos` vão para `/`; `#explorar` para `/explorar`; `#pacotes` e `#packs` para `/packs`; `#setup` para `/setup`; `#como-funciona` para `/como-funciona`. O hash é cortado no primeiro `#` ou `/` (`#cursos/zero` vai para `/`). Hash fora da lista não muda nada.
R12. A política de conteúdo vai numa meta tag nas páginas do grupo `(site)` e nas legais: `frame-src` só para o player dos vídeos, o login do Google e o giscus; `object-src 'none'`; `base-uri 'self'`. A página 404 sai sem ela.
R13. O redirecionamento por hash só roda nas páginas do grupo `(site)`, uma vez por carga, depois de o idioma estar pronto. Nas páginas legais e na 404 ele não existe.
R14. `.nojekyll`, `instalar.ps1`, `instalar.sh`, `og.png`, `selo/` e `vendor/` (`jszip.min.js`, `qrcode.js`) vêm de `apps/web/public/`, versionados. Os logos, `favicon.svg` e `apple-touch-icon.png` vêm de `packages/brand/logos/`, pela cópia do R6.
R15. `next.config.ts` usa `trailingSlash: false` (cada página sai como `<rota>.html` na raiz de `out/`) e `images.unoptimized` (sem otimização de imagem do Next).

## Arquivos

- `apps/web/next.config.ts:8` — export estático, `trailingSlash` e `images`
- `apps/web/src/features/arquivos/publicos.ts:43` — sitemap, robots e CNAME
- `apps/web/scripts/preparar.mjs:14` — logos e conferência dos dados
- `apps/web/scripts/pos-build.mjs:32` — conferência do export
- `apps/web/src/features/layout/EfeitosDeUrl.tsx:13` — rotas antigas com hash
- `apps/web/src/features/layout/Moldura.tsx:37` — único lugar que monta `EfeitosDeUrl`
- `apps/web/src/lib/csp.ts:8` — política de conteúdo
- `apps/web/src/app/(site)/layout.tsx:60` e `apps/web/src/features/legal/RaizLegal.tsx:12` — onde a meta entra
- `apps/web/src/app/global-not-found.tsx` — página 404
- `apps/web/public/.nojekyll` — arquivo do GitHub Pages; instaladores e `apps/web/public/vendor/` ficam na mesma pasta

## Testes

- `apps/web/test/exportacao.test.ts` — arquivos do export, `index.html` por pasta, dados de navegação. O arquivo inteiro é pulado quando falta `apps/web/out/index.html` (`apps/web/test/exportacao.test.ts:12`): sem o build antes, R1-R4 e R7-R8 ficam sem prova.
- `apps/web/test/legal.test.ts:89` — sitemap, robots, CNAME e security.txt
- `apps/web/test/logica.test.ts:164` — links antigos com hash (`#explorar`, `#pacotes`, `#cursos/zero` e hash desconhecido)
- `apps/web/test/midia.test.tsx:126` — política de conteúdo: origens do `frame-src` e `object-src 'none'`
- Sem teste para `base-uri`, para R13, R14 e R15, nem para o 404.

## Falhas conhecidas

- O site depende do GitHub Pages, que no plano grátis exige repositório público.
- A 404 é a única página sem a meta de política de conteúdo (`apps/web/src/app/global-not-found.tsx:12`).
- O CI não publica num endereço `*.github.io`: lá o CNAME sai vazio (R5) e `.github/workflows/publicar-site.yml:48` exige CNAME não vazio (`test -s`). Já `scripts/publicar-site.mjs:16` só confere se o arquivo existe e aceita o CNAME vazio.
- Ver também [maintenance-mode.md](maintenance-mode.md) e [seo.md](seo.md).
