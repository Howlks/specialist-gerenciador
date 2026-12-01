# Empacotamento do pacote npm

> Estado: pronto · Área: núcleo

## O que faz

Gera o pacote `specialist-agent`: o terminal, o conector MCP, o agente local e a janela do gerenciador num `.tgz` só. O mesmo arquivo vai para a Release do GitHub e para o npm.

## Regras

R1. `npm run build -w specialist-agent` e o `prepack` rodam `packages/cli/scripts/empacotar.mjs`.
R2. A pasta `dist` é apagada e recriada a cada build.
R3. A janela (`apps/gerenciador`) é gerada pelo Vite em `dist/interface`.
R4. O esbuild gera três arquivos ESM para Node 20: `specialist-agent.mjs`, `hw-worker.mjs` e `usage-worker.mjs`.
R5. Valores fixados no build: `__SA_GOOGLE_CLIENT_ID__` (`conta.googleClientIdDesktop` do config), `__SA_GOOGLE_SECRET__` (variável `SA_GOOGLE_DESKTOP_SECRET`), `__SA_SPONSORS__` (R14) e `__SA_FEED__` (R15). Sem valor no config ou na variável, os três primeiros saem como texto vazio.
R6. Vão junto: `dist/catalog.json` (cópia de `catalog/catalog.json`), `dist/icones/` (`icone.png` e `icone.ico`) e `dist/licencas/`.
R7. `dist/licencas/` leva os `OFL-*.txt` das fontes, `LICENSE-CONTENT.md`, `BRAND.md` e `TERCEIROS.txt` (versão e licença MIT de `react`, `react-dom` e `scheduler`, lidas de `node_modules`).
R8. O build copia todo `OFL-*.txt` de `packages/brand/fonts` e falha só quando não acha nenhum. Não confere cada fonte contra a licença dela.
R9. O pacote publica só `dist`, `README.md` e `LICENSE`. O executável é `dist/specialist-agent.mjs`. `packages/cli/LICENSE` é gerado pelo build, copiado do `LICENSE` da raiz, e o git o ignora (`.gitignore:10`).
R10. Licença declarada: `MIT AND CC-BY-4.0 AND OFL-1.1`. `publishConfig`: `access: public`, `provenance: true`.
R11. O pacote exige Node 20 ou mais novo. O repositório, para desenvolver, exige Node 22.22 ou mais novo.
R12. O terminal acha o catálogo em `dist/catalog.json`; rodando do código, usa `catalog/catalog.json` da raiz. Uma cópia baixada em `~/.specialist-agent/catalog.json` passa na frente quando o `atualizadoEm` dela é igual ou maior; cópia com defeito gera aviso e o terminal fica com a do pacote (detalhes em `core/catalog-validate-download.md`, R9 e R10).
R13. `npm run app` roda `scripts/dados.mjs`, depois `empacotar.mjs`, e abre `dist/specialist-agent.mjs abrir`. Sem `--instalar`, passa `SA_SEM_INSTALAR=1`. Para no primeiro passo que falha.
R14. `__SA_SPONSORS__` é o login de `apoio.githubSponsors` só quando `pro.ligado === true` e o login casa com `^[A-Za-z0-9-]{1,39}$`; senão, texto vazio.
R15. `__SA_FEED__` é `montarFeedApp({ config })`, com `geradoEm` igual à hora do build. The agent package only goes in with a Release URL of `Howlks/specialist-gerenciador` or `HerbertJulio/specialist-agent` (old name, owner transition) ending in `.tgz` and a 64-hex sha256; otherwise `url` and `sha256` are empty. `Howlks/specialist-agent` is another repository and is refused.
R16. O esbuild tira os comentários de licença (`legalComments: 'none'`) dos três arquivos de R4, não só da janela.
R17. No lançamento, `lancar-versao.yml` gera o `.tgz` com `npm pack` (que dispara o `prepack`) e o `SHA256SUMS.txt`, e o job `npm` publica esse mesmo arquivo (detalhes em `operations/versioning-and-release.md`).

## Arquivos

- `packages/cli/scripts/empacotar.mjs:33` — build do esbuild
- `packages/cli/package.json` — `bin`, `files`, `publishConfig`, `engines`
- `packages/cli/src/context.ts:13` — onde o terminal acha o catálogo
- `packages/core/src/node/catalog.ts:23` — `loadCatalog`, catálogo do pacote ou cópia baixada
- `packages/cli/src/pro/dono.ts:10` — `donoDoPro`, valor de `__SA_SPONSORS__`
- `scripts/feed-app.mjs:18` — `montarFeedApp`, usado no build
- `scripts/app.mjs:2` — `npm run app`
- `.github/workflows/lancar-versao.yml:117-120` — `npm pack` e `SHA256SUMS.txt` no lançamento

## Testes

- `packages/cli/test/cli.test.ts:51` — `donoDoPro` (R14): Sponsors sem `pro.ligado`, Pro ligado, login estranho e o config do repositório.
- `apps/web/test/dados.test.ts:59` — `montarFeedApp` (R15): refuses a package outside the Releases, accepts `Howlks/specialist-gerenciador` and `HerbertJulio/specialist-agent`; `apps/web/test/package-url-allowlist.test.ts` runs the full list of accepted and refused URLs.
- `packages/core/test/core.test.ts:320` — `loadCatalog` (R12): cópia mais nova, mais velha e quebrada.
- O build em si não tem teste unitário. O pacote gerado é instalado de verdade em `.github/workflows/testar-instalacao.yml:69`.

## Falhas conhecidas

- O catálogo embutido envelhece com o pacote: sem `--atualizar` (terminal) ou sem o feed do site (gerenciador), a pessoa vê os dados do dia do build.
- `dist/licencas/TERCEIROS.txt` lista só `react`, `react-dom` e `scheduler`, e o texto dele fala só da janela (`packages/cli/scripts/empacotar.mjs:76`). A lista é fixa no script (`empacotar.mjs:71`): uma dependência nova, na janela ou no bundle Node (que também perde os comentários de licença, R16), entra no pacote sem a licença dela. Hoje o bundle Node só importa pacotes do próprio repositório.
- Se sumir um `OFL-*.txt` e ficar outro, o build passa e a fonte vai no pacote sem a licença (`packages/cli/scripts/empacotar.mjs:66-67`).
