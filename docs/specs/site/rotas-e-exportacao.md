# Rotas e exportação estática

> Estado: pronto · Área: site

## O que faz
O site é um export estático do Next (`output: 'export'`), servido pelo GitHub Pages.
Além das páginas, o build gera os arquivos que o CLI, o gerenciador e os instaladores leem.

## Regras
R1. Páginas do grupo `(site)`: `/`, `/explorar`, `/packs`, `/setup`, `/como-funciona`, `/apoie`, `/selo`.
R2. Páginas legais em dois grupos, cada um com o seu `<html lang>`: `/termos`, `/privacidade`, `/transparencia`, `/seguranca` e `/terms`, `/privacy`, `/transparency`, `/security`.
R3. Arquivos gerados por rota estática: `/catalog.json`, `/app.json`, `/cursos.json`, `/CNAME`, `/robots.txt`, `/sitemap.xml`, `/.well-known/security.txt`.
R4. `/catalog.json` é igual a `catalog/catalog.json`. `/app.json` é igual a `catalog/app.json`.
R5. `CNAME` sai vazio em `*.github.io`, `localhost` e `127.0.0.1`.
R6. Antes do build, `preparar.mjs` copia os logos e para se faltar algum arquivo em `catalog/`.
R7. Depois do build, `pos-build.mjs` copia cada `<rota>.html` para `<rota>/index.html` quando a pasta existe.
R8. `pos-build.mjs` também copia os dados de navegação em pastas `__next.<x>/` para o nome com pontos. Só o build no Windows cria essas pastas.
R9. O build para se faltar um destes: `.nojekyll`, `index.html`, `404.html`, `catalog.json`, `app.json`, `cursos.json`, `termos.html`, `terms.html`, `.well-known/security.txt`, `robots.txt`.
R10. Endereço que não existe cai no `404.html`, com texto em português e em inglês.
R11. Links antigos com hash (`/#explorar`, `/#pacotes`, `/#setup`) levam à página nova e mantêm a query.
R12. A política de conteúdo vai numa meta tag: `frame-src` só para o player dos vídeos, o login do Google e o giscus; `object-src 'none'`; `base-uri 'self'`.

## Arquivos
- `apps/web/next.config.ts:8` — export estático
- `apps/web/src/features/arquivos/publicos.ts:19` — sitemap, robots e CNAME
- `apps/web/scripts/preparar.mjs:14` — conferência dos dados
- `apps/web/scripts/pos-build.mjs:32` — conferência do export
- `apps/web/src/features/layout/EfeitosDeUrl.tsx:13` — rotas antigas com hash
- `apps/web/src/lib/csp.ts:8` — política de conteúdo
- `apps/web/src/app/global-not-found.tsx` — página 404

## Testes
- `apps/web/test/exportacao.test.ts` — arquivos do export, `index.html` por pasta, dados de navegação
- `apps/web/test/legal.test.ts` — sitemap, robots, CNAME e security.txt
- `apps/web/test/logica.test.ts` — links antigos com hash

## Falhas conhecidas
- O site depende do GitHub Pages, que no plano grátis exige repositório público.
- Ver também [manutencao.md](manutencao.md) e [seo.md](seo.md).
