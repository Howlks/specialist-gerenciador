# Pipeline de dados

> Estado: pronto · Área: operação

## O que faz

`node scripts/dados.mjs` confere o catálogo, os cursos e o config em `data/` e gera em `catalog/` os arquivos públicos que o site publica e que o terminal e o gerenciador usam. Roda antes de `build`, `dev`, `typecheck` e `app:previa`.

## Regras

R1. Entrada, editada à mão ou por robô: `data/catalogo.json`, `data/estatisticas.json`, `data/config.json`, `data/cursos.json`, `data/seguranca.json`, `data/seguranca-revisao.json`.
R2. Saída, sempre gerada: `catalog/catalog.json`, `catalog/app.json`, `catalog/cursos.json`, `catalog/npm.json`. Não edite à mão.
R3. Qualquer problema de validação para tudo com saída 1, a mensagem `Dados parados` e a lista de problemas. Nada é gravado pela metade.
R4. `catalog.json`: cada item ganha `os`, `deps` e `need` completos, `gh` (das estatísticas) e `seg` (selo de segurança).
R5. `atualizadoEm` do catálogo público é o das estatísticas. `site` vem de `config.marca.url`.
R6. Os achados de segurança saem sem `trecho` e sem `linha`: código de terceiros não vai para o site.
R7. `app.json` é o feed do agente: `app.versao`, `app.agente` (`url`, `sha256`), afiliados, apoio (`githubSponsors`, `temPix`) e `cursos` (verdadeiro só com `config.cursos.mostrar === true`).
R8. The feed only accepts a package at `https://github.com/Howlks/specialist-gerenciador/releases/download/<tag>/<file>.tgz` or `https://github.com/HerbertJulio/specialist-agent/releases/download/<tag>/<file>.tgz` (old name, owner transition), with a 64-hex sha256. `Howlks/specialist-agent` is another repository and is refused. Otherwise `url` and `sha256` are empty. Same rule as `operacao/cadeia-de-suprimentos.md` R4.
R9. O feed leva só dados públicos, campo a campo: nunca o responsável, o e-mail, o CNPJ nem a chave Pix.
R10. `npm.json` guarda a versão publicada no npm, só se for a 3 ou mais nova. Sem internet ou com erro: vazio.
R11. `config.cursos.supabaseAnonKey` com chave secreta (`sb_secret_` ou papel `service_role`) para o build.
R12. `scripts/build.mjs` é um atalho para `dados.mjs`.
R13. `npm run build` roda `dados.mjs`, o build do site e `scripts/manutencao.mjs`, nessa ordem.
R14. Entradas opcionais, com padrão vazio quando faltam: `data/cursos.json` (`{ versao: 1, cursos: [] }`), `data/seguranca.json` (`{ conteudo: {} }`) e `data/seguranca-revisao.json` (`{}`).
R15. Selo: `seg.verificadoEm` cai para `estatisticas.atualizadoEm` quando falta. Item que não é varrido (tipo fora de `plugin`, `mod`, `skill`, `mcp`) recebe só os achados de pacote (`npx`, `uvx`). `limiteEstrelas` vem de `config.curadoria.limiteEstrelas`, com padrão 500.
R16. Trava de risco: item com selo efetivo `risco` (a revisão da curadoria vale por cima do robô) e sem `avancado` ganha `avancado: 1` e o aviso `risco` em PT e EN, e sai dos packs comuns. Detalhe em `operacao/seguranca-do-catalogo.md` (R14).
R17. `validarCursos` entra na mesma checagem: lista `cursos` obrigatória; `id` em letras minúsculas, números e hífen, sem repetir; `status` `em-breve` ou `aberto`; título no curso, no módulo e na aula; pelo menos um módulo e uma aula por módulo; `checkout`, quando vem, com `https://`; vídeo de aula de prévia só como id ou link do YouTube.
R18. `catalog/cursos.json` leva só `id`, `status`, `titulo`, `subtitulo`, `nivel`, `duracao`, `preco`, `checkout`, `certificado`, `gratis`, `en` e `modulos`. O vídeo só vai na aula com `previa`, reduzido ao id do YouTube. `checkout` sem `https://` sai vazio.
R19. `checarConfigCursos` confere também: `supabaseUrl` só como `https://<host>[:porta]` ou `http://localhost`/`127.0.0.1`; URL e chave vêm juntas; `listaEspera` com `https://`; `bucket` só com letras minúsculas, números, ponto, hífen e sublinhado; `login`, quando vem, lista não vazia só com `google` e `email`.
R20. `npm test` passa por `dados.mjs` via `npm run build`.
R21. Só `catalog/catalog.json` é versionado; os outros três estão no `.gitignore`. O teste exige `catalog/catalog.json` igual à saída gerada.
R22. O build e o dev do site param com saída 1 se faltar algum dos quatro arquivos em `catalog/` (`apps/web/scripts/preparar.mjs`, via `predev` e `prebuild`).

## Arquivos

- `scripts/dados.mjs:37` — `gerarDados`; `:47` — `principal`; `:25` — `versaoNoNpm`
- `scripts/catalogo-publico.mjs:34` — `montarCatalogoPublico`; `:13` — `seloDe`; `:29` — `travarRisco`
- `scripts/feed-app.mjs:11` — `pacoteAgente`; `:18` — `montarFeedApp`
- `scripts/cursos.mjs:29` — `validarCursos`; `:57` — `montarCursosPublicos`; `:99` — `checarConfigCursos`
- `apps/web/scripts/preparar.mjs:14` — confere os arquivos de `catalog/`
- `package.json` — scripts `dados`, `build`, `dev`, `typecheck`, `app:previa`, `test`
- `.gitignore:11-13` — `catalog/app.json`, `catalog/cursos.json`, `catalog/npm.json`

## Testes

- `apps/web/test/dados.test.ts` — catálogo igual ao versionado, gate, feed, cursos públicos, chave secreta, versão do npm
- `tests/test-seguranca.mjs` — catálogo público com selo e sem trecho de código; trava de risco e revisão

## Falhas conhecidas

- `data/config.json:54` aponta o pacote para `HerbertJulio/specialist-agent`. É intencional (transição de dono) e depende do redirecionamento do GitHub.
- JSON inválido em `data/cursos.json` é lido fora do `try` (`scripts/dados.mjs:48`): o script cai com o erro bruto do Node, sem `Dados parados` e sem a lista de problemas. Não grava nada, mas a mensagem não diz qual arquivo conferir.
