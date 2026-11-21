# Versão e lançamento

> Estado: pronto · Área: operação

## O que faz

A Action "Lançar versão" decide o número pelos commits, testa, instala de verdade nos três sistemas, gera o pacote, cria a tag e a Release, publica o mesmo arquivo no npm e publica o site. Há uma versão só para o gerenciador e para o pacote npm.

## Regras

**Número da versão** (`scripts/versao.mjs`)
R1. Lê os commits desde a última tag `v*`, no padrão `tipo(escopo): mensagem`. A última tag é a maior versão semver, não a mais recente no histórico; tag `v*` fora do semver é ignorada.
R2. `feat` sobe a versão do meio; `fix`, `perf`, `refactor` e `revert` sobem a última; `!` depois do tipo ou `BREAKING CHANGE:` no corpo sobe a primeira.
R3. Commit `docs`, `ci`, `chore`, `test`, `style`, `build`, de tipo desconhecido ou fora do padrão (como `Merge ...`) não pesa. Sem commit que pese: não lança (`lancar=false`).
R4. Sem a tag da versão que está no `package.json`, lança essa versão mesma.
R5. `--tipo patch|minor|major` força o peso. `--aplicar <v>` grava a versão em `package.json`, `packages/cli/package.json` e `apps/gerenciador/package.json`. `--tipo` fora de `auto`, `patch`, `minor` e `major` lança erro; `--aplicar` com versão fora do semver também.
R6. `--notas` gera as notas em Markdown, agrupadas em "Mudanças grandes", "Novidades" e "Correções e melhorias". Sem commit que pese, imprime `Ajustes internos.`.

**Action**
R7. Gatilho: push em `main` ou `v3` que muda `apps/**`, `packages/**` ou `package-lock.json`, e "Run workflow". Só roda sozinha com `SA_AUTOMACAO=ligada`.
R8. Ordem dos jobs: `versao`; `testar` (`npm ci`, `typecheck`, `test`) e `instalacao` em paralelo; `lancar`; depois `npm` e `site`.
R9. `lancar` roda `git pull --rebase origin <branch>`, grava a versão, roda `npm install --package-lock-only`, roda `npm pack`, gera `SHA256SUMS.txt` e roda `ligar-agente.mjs`. Depois faz commit `chore(release): vX.Y.Z` (com o `package-lock.json`), cria a tag e dá push na branch.
R10. `ligar-agente.mjs` grava em `data/config.json` a versão, o endereço do `.tgz` na Release e o sha256 dele. Recusa tag diferente de `v<versão>` e arquivo com outro nome. Um terceiro argumento, `dono/repositorio`, troca o `REPO_DO_PACOTE` no endereço.
R11. A Release leva o `.tgz` e o `SHA256SUMS.txt`, marcada como a mais recente. As notas são as do `--notas` mais uma seção fixa "Como instalar", com os comandos do PowerShell, do curl e do `npx`.
R12. O job `npm` só roda com `SA_NPM=ligado`. Recusa tag fora de `vX.Y.Z`. Baixa da Release só o `.tgz` e o `SHA256SUMS.txt`, confere com `sha256sum -c` e publica esse arquivo.
R13. A publicação no npm usa OIDC (publicação confiável), sem token guardado, com proveniência (`publishConfig.provenance`).
R14. Versão que já está no npm é pulada. O campo `npm` do "Run workflow" publica uma tag já lançada (formato `vX.Y.Z`).
R15. O job `site` chama "Publicar o site" na tag nova. Ele depende só de `versao` e `lancar`: com `SA_NPM` desligado, a versão sai na Release e no site, mas não no npm. "Publicar o site" repete a trava `SA_AUTOMACAO` e roda `npm run build`, que roda `scripts/manutencao.mjs` no fim.
R16. Permissões: o workflow tem só `contents: write`; o job `npm` troca para `contents: read` e `id-token: write`. Uma execução por vez (`concurrency: lancar-versao`, sem cancelar a que está rodando).
R17. Segredo opcional: `SA_GOOGLE_DESKTOP_SECRET`, usado só no passo que gera o pacote.

## Arquivos

- `scripts/versao.mjs:25` — `classificar`; `:45` — `proximaVersao`; `:80` — `ultimaTag`; `:95` — `aplicar`
- `scripts/ligar-agente.mjs:15` — argumentos; `:17` — `REPO_DO_PACOTE`
- `.github/workflows/lancar-versao.yml` — Action; `:32` permissões; `:110` passo de lançar; `:145` permissões do `npm`
- `.github/workflows/publicar-site.yml:33` — trava do site
- `package.json:12` — `build` com `manutencao.mjs`
- `docs/PUBLICAR.md` — passo a passo e a transição de dono

## Testes

- `tests/test-versao.mjs` — peso de cada commit, próxima versão, notas
- O workflow, `ligar-agente.mjs` e a escolha da última tag não têm teste.

## Falhas conhecidas

- Com `data/manutencao.json` ligado, o job `testar` roda o build com o aviso de manutenção no lugar das páginas, e os testes do site exportado falham (`scripts/manutencao.mjs:16`, `apps/web/test/exportacao.test.ts`). Lançar versão exige desligar a manutenção antes.
- O endereço gravado ainda é `HerbertJulio/specialist-agent` (`scripts/ligar-agente.mjs:17`). É a transição descrita em `docs/PUBLICAR.md`; depende do redirecionamento do GitHub.
- O `.tgz` e o `SHA256SUMS.txt` não são assinados (veja `cadeia-de-suprimentos.md`).
- O robô faz commit e push direto na branch do produto (`.github/workflows/lancar-versao.yml:126`).
