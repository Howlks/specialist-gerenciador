# Versão e lançamento

> Estado: pronto · Área: operação

## O que faz

A Action "Lançar versão" decide o número pelos commits, testa, instala de verdade nos três sistemas, gera o pacote, cria a tag e a Release, publica o mesmo arquivo no npm e publica o site. Há uma versão só para o gerenciador e para o pacote npm.

## Regras

**Número da versão** (`scripts/versao.mjs`)
R1. Lê os commits desde a última tag `v*`, no padrão `tipo(escopo): mensagem`.
R2. `feat` sobe a versão do meio; `fix`, `perf`, `refactor` e `revert` sobem a última; `!` depois do tipo ou `BREAKING CHANGE:` no corpo sobe a primeira.
R3. Só `docs`, `ci`, `chore`, `test`, `style` ou `build`: não lança (`lancar=false`).
R4. Sem a tag da versão que está no `package.json`, lança essa versão mesma.
R5. `--tipo patch|minor|major` força o peso. `--aplicar <v>` grava a versão em `package.json`, `packages/cli/package.json` e `apps/gerenciador/package.json`.
R6. `--notas` gera as notas em Markdown, agrupadas em "Mudanças grandes", "Novidades" e "Correções e melhorias".

**Action**
R7. Gatilho: push em `main` ou `v3` que muda `apps/**`, `packages/**` ou `package-lock.json`, e "Run workflow". Só roda sozinha com `SA_AUTOMACAO=ligada`.
R8. Ordem dos jobs: `versao`; `testar` (`npm ci`, `typecheck`, `test`) e `instalacao` em paralelo; `lancar`; depois `npm` e `site`.
R9. `lancar` grava a versão, roda `npm pack`, gera `SHA256SUMS.txt`, roda `ligar-agente.mjs`, faz commit `chore(release): vX.Y.Z`, cria a tag e dá push na branch.
R10. `ligar-agente.mjs` grava em `data/config.json` a versão, o endereço do `.tgz` na Release e o sha256 dele. Recusa tag diferente de `v<versão>` e arquivo com outro nome.
R11. A Release leva o `.tgz` e o `SHA256SUMS.txt`, marcada como a mais recente.
R12. O job `npm` só roda com `SA_NPM=ligado`. Ele baixa o `.tgz` da Release, confere com `sha256sum -c` e publica esse arquivo.
R13. A publicação no npm usa OIDC (publicação confiável), sem token guardado, com proveniência (`publishConfig.provenance`).
R14. Versão que já está no npm é pulada. O campo `npm` do "Run workflow" publica uma tag já lançada (formato `vX.Y.Z`).
R15. O job `site` chama "Publicar o site" na tag nova.
R16. Permissões do workflow: `contents: write`, `id-token: write`. Uma execução por vez (`concurrency`).
R17. Segredo opcional: `SA_GOOGLE_DESKTOP_SECRET`, usado só no passo que gera o pacote.

## Arquivos

- `scripts/versao.mjs:25` — `classificar`; `:45` — `proximaVersao`; `:95` — `aplicar`
- `scripts/ligar-agente.mjs:17` — `REPO_DO_PACOTE`
- `.github/workflows/lancar-versao.yml` — Action
- `docs/PUBLICAR.md` — passo a passo e a transição de dono

## Testes

- `tests/test-versao.mjs` — peso de cada commit, próxima versão, notas

## Falhas conhecidas

- Com `data/manutencao.json` ligado, o job `testar` roda o build com o aviso de manutenção no lugar das páginas, e os testes do site exportado falham (`scripts/manutencao.mjs:16`, `apps/web/test/exportacao.test.ts`). Lançar versão exige desligar a manutenção antes.
- O endereço gravado ainda é `HerbertJulio/specialist-agent` (`scripts/ligar-agente.mjs:17`). É a transição descrita em `docs/PUBLICAR.md`; depende do redirecionamento do GitHub.
- `id-token: write` vale para todos os jobs, não só para o `npm`.
- O `.tgz` e o `SHA256SUMS.txt` não são assinados (veja `cadeia-de-suprimentos.md`).
- O robô faz commit e push direto na branch do produto.
- `docs/ARQUITETURA.md:57` diz "commits em português"; o histórico e a regra de versão usam mensagens em inglês.
