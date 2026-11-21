# Empacotamento do pacote npm

> Estado: pronto · Área: núcleo

## O que faz

Gera o pacote `specialist-agent`: o terminal, o conector MCP, o agente local e a janela do gerenciador num `.tgz` só. O mesmo arquivo vai para a Release do GitHub e para o npm.

## Regras

R1. `npm run build -w specialist-agent` e o `prepack` rodam `packages/cli/scripts/empacotar.mjs`.
R2. A pasta `dist` é apagada e recriada a cada build.
R3. A janela (`apps/gerenciador`) é gerada pelo Vite em `dist/interface`.
R4. O esbuild gera três arquivos ESM para Node 20: `specialist-agent.mjs`, `hw-worker.mjs` e `usage-worker.mjs`.
R5. Valores fixados no build: `__SA_GOOGLE_CLIENT_ID__` (do config), `__SA_GOOGLE_SECRET__` (variável `SA_GOOGLE_DESKTOP_SECRET`), `__SA_SPONSORS__` (dono do Pro) e `__SA_FEED__` (feed do app para o primeiro uso sem internet).
R6. Vão junto: `dist/catalog.json` (cópia de `catalog/catalog.json`), `dist/icones/` e `dist/licencas/`.
R7. `dist/licencas/` leva os `OFL-*.txt` das fontes, `LICENSE-CONTENT.md`, `MARCA.md` e `TERCEIROS.txt` (licenças MIT de `react`, `react-dom` e `scheduler`).
R8. O build falha se faltar algum `OFL-*.txt` em `packages/brand/fonts`.
R9. O pacote publica só `dist`, `README.md` e `LICENSE`. O executável é `dist/specialist-agent.mjs`.
R10. Licença declarada: `MIT AND CC-BY-4.0 AND OFL-1.1`. `publishConfig`: `access: public`, `provenance: true`.
R11. O pacote exige Node 20 ou mais novo. O repositório, para desenvolver, exige Node 22.22 ou mais novo.
R12. O terminal acha o catálogo em `dist/catalog.json`; rodando do código, usa `catalog/catalog.json` da raiz.

## Arquivos

- `packages/cli/scripts/empacotar.mjs:33` — build do esbuild
- `packages/cli/package.json` — `bin`, `files`, `publishConfig`
- `packages/cli/src/context.ts:13` — onde o terminal acha o catálogo
- `scripts/feed-app.mjs:16` — `montarFeedApp`, usado no build

## Testes

- Sem teste unitário. O pacote gerado é instalado de verdade em `.github/workflows/testar-instalacao.yml`.

## Falhas conhecidas

- O catálogo embutido envelhece com o pacote: sem `--atualizar` (terminal) ou sem o feed do site (gerenciador), a pessoa vê os dados do dia do build.
- `dist/licencas/TERCEIROS.txt` lista só `react`, `react-dom` e `scheduler`, que são as únicas dependências de terceiros empacotadas hoje. A lista é fixa no script: uma dependência nova entra no pacote sem a licença dela (`empacotar.mjs:71`).
