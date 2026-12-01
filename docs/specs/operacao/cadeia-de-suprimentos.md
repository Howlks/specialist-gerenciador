# Cadeia de suprimentos do próprio projeto

> Estado: parcial · Área: operação

## O que faz

Descreve como o pacote do Specialist Agent chega ao computador da pessoa e o que protege esse caminho hoje. Cobre o repositório, a Release, o npm, os instaladores e a atualização do agente. A segurança dos itens de terceiros está em `seguranca-do-catalogo.md`.

## Regras

**O que existe**
R1. Um arquivo só: o `.tgz` gerado em "Lançar versão" vai para a Release e é o mesmo publicado no npm, conferido pelo `SHA256SUMS.txt` da Release antes de publicar.
R2. O npm recebe o pacote por OIDC, sem token, com atestação de proveniência (`publishConfig.provenance: true`).
R3. O sha256 do `.tgz` fica em `SHA256SUMS.txt` na Release e em `/app.json` no site.
R4. The installers and the agent update only accept a package from `https://github.com/Howlks/specialist-gerenciador/releases/download/<tag>/<file>.tgz` or `https://github.com/HerbertJulio/specialist-agent/releases/download/<tag>/<file>.tgz` (the old name of this repository, which redirects here; installed 3.2.0 agents only accept it, so the transition release still uses it), and they check the sha256 from the feed. `Howlks/specialist-agent` is a different repository and is never accepted. The rule applies to the initial address: the download follows redirects (`apps/gerenciador/src/agente/atualizacao.ts:99`, `curl -L` and `Invoke-WebRequest`), and the final destination is protected only by the sha256. `<tag>` is `vX.Y.Z` (ASCII digits) and `<file>` starts with a letter or digit and only has letters, digits, `.`, `_` and `-`, because `fetch` and `Invoke-WebRequest` turn `\` into `/`, decode `%2e` and resolve dot segments before downloading. The same case-sensitive rule is copied in five places (see "Arquivos"), and each one matches the whole raw string, so a query, fragment, user info, port, host in another case, dot segment, `\` or `%` escape is refused everywhere; `apps/web/test/package-url-allowlist.test.ts` runs the same cases against all five.
R5. O feed com o hash sai pelo site (GitHub Pages, branch `gh-pages` do mesmo repositório) e o arquivo pela Release. Os dois são gerados no mesmo job `lancar` (`.github/workflows/lancar-versao.yml:113-122`) e não são origens independentes (veja R15).
R6. Quando o instalador baixa o Node.js, ele vem de `nodejs.org/dist/latest-v24.x` (a mais nova da 24, sem versão fixa) e é conferido pelo `SHASUMS256.txt` do mesmo servidor.
R7. Toda instalação é na pasta do usuário, sem administrador. O carregador volta para a versão anterior só se o `import` da nova falhar (`packages/cli/src/agente/caminhos.ts:128-133`); uma versão que carrega e cai depois não volta. Ficam guardadas só a versão em uso e a anterior (`apps/gerenciador/src/agente/atualizacao.ts:169-177`).
R8. Cada versão é instalada de verdade nos três sistemas antes de sair (veja `teste-de-instalacao.md`).
R9. As dependências de fora têm versão exata nos `package.json`; os pacotes internos do workspace (`@specialist-agent/*`) usam `"*"`. Os workflows instalam com `npm ci`. O job `lancar` regrava o `package-lock.json` com `npm install --package-lock-only --ignore-scripts` depois de trocar a versão (`.github/workflows/lancar-versao.yml:115`).
R10. O relato de falhas é privado: `SECURITY.md` aponta para o relato privado do GitHub e para `hello@howlks.com`. O site publica `/.well-known/security.txt` com o e-mail do responsável e a página de segurança.
R10a. Toda action é fixada pelo commit, com a versão no comentário. O Dependabot propõe as trocas.
R10b. Dependabot semanal para npm e actions, na `v3`, só com versão publicada há 7 dias ou mais (`cooldown`).
R10c. CodeQL (`javascript-typescript` e `actions`) e OpenSSF Scorecard em `codigo.yml`. Só rodam com o repositório público.
R10d. `id-token: write` existe só no job `npm` (`.github/workflows/lancar-versao.yml:147`) e no job `scorecard` (`.github/workflows/codigo.yml:42`).

**O que falta**
R12. Não há varredura de segredos no CI. Ao abrir o repositório, ligar a do GitHub com proteção de push (grátis em repositório público).
R13. O `.tgz` e o `SHA256SUMS.txt` não são assinados (sem cosign, sem atestação de artefato do GitHub).
R14. Os instaladores `irm | iex` e `curl | sh` não têm verificação própria: valem pelo HTTPS do site.
R15. O feed e o arquivo dependem da mesma conta do GitHub: quem controla o repositório troca os dois.
R16. O `SHASUMS256.txt` do Node.js não tem a assinatura GPG conferida.
R17. Sem proteção de branch: os robôs e qualquer pessoa com escrita dão push direto na branch do produto.
R18. `npm ci` roda scripts de instalação das dependências.
R20. O catálogo baixado com `--atualizar` e o `npx -y specialist-agent` do conector não fixam versão nem hash. `SPECIALIST_CATALOG_URL` troca o endereço do catálogo por qualquer `https` (`packages/core/src/catalog.ts:139-141`, `packages/cli/src/context.ts:59`).

**Outros caminhos**
R21. Os instaladores aceitam `SA_PACOTE`, um `.tgz` local instalado sem conferir sha256 nem endereço (`apps/web/public/instalar.sh:81-82`, `apps/web/public/instalar.ps1:82-83`), e `SA_SITE`, que troca o site de onde vem o `/app.json` (`instalar.sh:14`, `instalar.ps1:18`).
R22. O instalador usa sem conferência o Node do sistema se for 20 ou mais novo e não estiver em pasta de gerenciador de versões (`instalar.sh:52-62`, `instalar.ps1:37-55`), ou o que já está em `~/.specialist-agent/node`. `SA_NODE_PROPRIO` força o Node próprio.
R23. "Run workflow" com o campo `npm` publica no npm o `.tgz` de uma tag já lançada (formato `vX.Y.Z`), só com `SA_NPM=ligado` e se a versão ainda não estiver no npm (`.github/workflows/lancar-versao.yml:27-30`, `:142`).

## Arquivos

- `.github/workflows/lancar-versao.yml` — job `lancar` (pacote, hash, Release) e job `npm` (baixa da Release, confere, publica)
- `.github/workflows/codigo.yml` — CodeQL e Scorecard
- `.github/dependabot.yml` — atualizações com espera de 7 dias
- `packages/cli/package.json` — `publishConfig`
- `apps/web/public/instalar.sh:121`, `apps/web/public/instalar.ps1:89` — installers and the address rule
- `apps/gerenciador/src/agente/pacote.ts:19` — address rule (`urlDoPacote`); `apps/gerenciador/src/agente/atualizacao.ts:132` — sha256 check
- `scripts/feed-app.mjs:14`, `apps/web/src/lib/config.ts:37-42` — regra do endereço no feed e no site
- `packages/cli/src/agente/caminhos.ts:52` — carregador com volta de versão
- `SECURITY.md`, `apps/web/src/features/legal/security-txt.ts` — como relatar

## Testes

- `.github/workflows/testar-instalacao.yml` — instalação de verdade (com pacote local por `SA_PACOTE`)
- `apps/gerenciador/tests/agente/agente.test.ts` — recusa de pacote fora da regra e de sha256 errado; guarda só a versão em uso e a anterior
- `apps/web/test/package-url-allowlist.test.ts` — R4: the same accepted and refused URLs against the five copies (`urlDoPacote`, both `pacoteAgente`, the `.sh` check run with Node and the `.ps1` pattern, plus real PowerShell on Windows)

## Falhas conhecidas

- O relato privado de vulnerabilidade precisa ser ligado no GitHub antes de abrir o repositório; enquanto não for, o link do `SECURITY.md` dá 404 (`docs/COMUNIDADE.md`, seção "Antes de tornar o repositório público").
- A publicação confiável do npm ainda aponta para o dono antigo: a próxima publicação é recusada até trocar (`docs/PUBLICAR.md:53`).
- Com o repositório privado, o download da Release sem login falha: instalador e atualização param.
- O endereço gravado no feed ainda é o do dono antigo (`scripts/ligar-agente.mjs:17`, `data/config.json:54`). O download depende do redirecionamento do GitHub; se alguém recriar `HerbertJulio/specialist-agent`, os agentes param de se atualizar (`docs/PUBLICAR.md:60`). O sha256 do feed ainda barra arquivo trocado.
- Os comentários dos instaladores dizem "duas origens diferentes" (`apps/web/public/instalar.sh:80`, `apps/web/public/instalar.ps1:79`), mas feed e arquivo vêm do mesmo repositório (R5, R15).
