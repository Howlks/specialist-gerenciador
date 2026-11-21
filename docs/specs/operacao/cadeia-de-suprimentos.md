# Cadeia de suprimentos do próprio projeto

> Estado: parcial · Área: operação

## O que faz

Descreve como o pacote do Specialist Agent chega ao computador da pessoa e o que protege esse caminho hoje. Cobre o repositório, a Release, o npm, os instaladores e a atualização do agente. A segurança dos itens de terceiros está em `seguranca-do-catalogo.md`.

## Regras

**O que existe**
R1. Um arquivo só: o `.tgz` gerado em "Lançar versão" vai para a Release e é o mesmo publicado no npm, conferido por sha256 antes de publicar.
R2. O npm recebe o pacote por OIDC, sem token, com atestação de proveniência (`publishConfig.provenance: true`).
R3. O sha256 do `.tgz` fica em `SHA256SUMS.txt` na Release e em `/app.json` no site.
R4. Os instaladores e a atualização do agente só aceitam pacote de `github.com/(Howlks|HerbertJulio)/specialist-agent/releases/download/...` e conferem o sha256 do feed.
R5. São duas origens independentes: o site (feed com o hash) e a Release (arquivo).
R6. O Node.js baixado pelo instalador vem de `nodejs.org` e é conferido pelo `SHASUMS256.txt` do mesmo servidor.
R7. Toda instalação é na pasta do usuário, sem administrador. O agente guarda a versão anterior e volta para ela se a nova não abrir.
R8. Cada versão é instalada de verdade nos três sistemas antes de sair (veja `teste-de-instalacao.md`).
R9. As dependências têm versão exata nos `package.json`, e os workflows instalam com `npm ci` a partir do `package-lock.json`.
R10. O relato de falhas é privado: `SECURITY.md` aponta para o relato privado do GitHub e para `hello@howlks.com`.
R10a. Toda action é fixada pelo commit, com a versão no comentário. O Dependabot propõe as trocas.
R10b. Dependabot semanal para npm e actions, na `v3`, só com versão publicada há 7 dias ou mais (`cooldown`).
R10c. CodeQL (`javascript-typescript` e `actions`) e OpenSSF Scorecard em `codigo.yml`. Só rodam com o repositório público.
R10d. `id-token: write` existe só no job `npm`.

**O que falta**
R12. Não há varredura de segredos no CI. Ao abrir o repositório, ligar a do GitHub com proteção de push (grátis em repositório público).
R13. O `.tgz` e o `SHA256SUMS.txt` não são assinados (sem cosign, sem atestação de artefato do GitHub).
R14. Os instaladores `irm | iex` e `curl | sh` não têm verificação própria: valem pelo HTTPS do site.
R15. O feed e o arquivo dependem da mesma conta do GitHub: quem controla o repositório troca os dois.
R16. O `SHASUMS256.txt` do Node.js não tem a assinatura GPG conferida.
R17. Sem proteção de branch: os robôs e qualquer pessoa com escrita dão push direto na branch do produto.
R18. `npm ci` roda scripts de instalação das dependências.
R20. O catálogo baixado com `--atualizar` e o `npx -y specialist-agent` do conector não fixam versão nem hash.

## Arquivos

- `.github/workflows/lancar-versao.yml` — job `npm` (baixa da Release, confere, publica)
- `.github/workflows/codigo.yml` — CodeQL e Scorecard
- `.github/dependabot.yml` — atualizações com espera de 7 dias
- `packages/cli/package.json` — `publishConfig`
- `apps/web/public/instalar.sh`, `apps/web/public/instalar.ps1` — instaladores
- `apps/gerenciador/src/agente/pacote.ts` — regra do endereço e conferência do sha256
- `scripts/feed-app.mjs:9` — regra do endereço no feed
- `SECURITY.md` — como relatar

## Testes

- `.github/workflows/testar-instalacao.yml` — instalação de verdade (com pacote local)
- `apps/gerenciador/tests/agente/agente.test.ts` — recusa de pacote fora da regra e de sha256 errado

## Falhas conhecidas

- O relato privado de vulnerabilidade precisa ser ligado no GitHub antes de abrir o repositório; enquanto não for, o link do `SECURITY.md` dá 404 (`docs/COMUNIDADE.md`, seção "Antes de tornar o repositório público").
- A publicação confiável do npm ainda aponta para o dono antigo: a próxima publicação é recusada até trocar (`docs/PUBLICAR.md`, "Configurar uma vez", passo 2).
- Com o repositório privado, o download da Release sem login falha: instalador e atualização param.
