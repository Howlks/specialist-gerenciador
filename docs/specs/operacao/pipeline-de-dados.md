# Pipeline de dados

> Estado: pronto · Área: operação

## O que faz

`node scripts/dados.mjs` confere o catálogo, os cursos e o config em `data/` e gera em `catalog/` os arquivos públicos que o site publica e que o terminal e o gerenciador usam. Roda antes de `build`, `dev` e `typecheck`.

## Regras

R1. Entrada, editada à mão ou por robô: `data/catalogo.json`, `data/estatisticas.json`, `data/config.json`, `data/cursos.json`, `data/seguranca.json`, `data/seguranca-revisao.json`.
R2. Saída, sempre gerada: `catalog/catalog.json`, `catalog/app.json`, `catalog/cursos.json`, `catalog/npm.json`. Não edite à mão.
R3. Qualquer problema de validação para tudo com saída 1 e a lista de problemas. Nada é gravado pela metade.
R4. `catalog.json`: cada item ganha `os`, `deps` e `need` completos, `gh` (das estatísticas) e `seg` (selo de segurança).
R5. `atualizadoEm` do catálogo público é o das estatísticas. `site` vem de `config.marca.url`.
R6. Os achados de segurança saem sem `trecho` e sem `linha`: código de terceiros não vai para o site.
R7. `app.json` é o feed do agente: `app.versao`, `app.agente` (`url`, `sha256`), afiliados, apoio (`githubSponsors`, `temPix`) e `cursos`.
R8. O feed só aceita pacote em `https://github.com/(Howlks|HerbertJulio)/specialist-agent/releases/download/<tag>/<arquivo>.tgz` com sha256 de 64 hex. Fora disso, `url` e `sha256` saem vazios.
R9. O feed leva só dados públicos, campo a campo: nunca o responsável, o e-mail, o CNPJ nem a chave Pix.
R10. `npm.json` guarda a versão publicada no npm, só se for a 3 ou mais nova. Sem internet ou com erro: vazio.
R11. `config.cursos.supabaseAnonKey` com chave secreta (`sb_secret_` ou papel `service_role`) para o build.
R12. `scripts/build.mjs` é um atalho para `dados.mjs`.
R13. `npm run build` roda `dados.mjs`, o build do site e `scripts/manutencao.mjs`, nessa ordem.

## Arquivos

- `scripts/dados.mjs:37` — `gerarDados`; `:47` — `principal`
- `scripts/catalogo-publico.mjs:21` — `montarCatalogoPublico`
- `scripts/feed-app.mjs:9` — `pacoteAgente`; `:16` — `montarFeedApp`
- `scripts/cursos.mjs:99` — `checarConfigCursos`
- `package.json` — scripts `dados`, `build`, `dev`, `typecheck`

## Testes

- `apps/web/test/dados.test.ts` — dados gerados e feed
- `tests/test-seguranca.mjs` — catálogo público com selo e sem trecho de código

## Falhas conhecidas

- `catalog/app.json` muda a cada execução por causa de `geradoEm`: `typecheck` e `dev` sujam a árvore do git.
- `catalog/npm.json` depende da rede: o mesmo commit gera arquivo diferente com e sem internet.
- `data/config.json` aponta o pacote para `HerbertJulio/specialist-agent`. É intencional (transição de dono) e depende do redirecionamento do GitHub.
