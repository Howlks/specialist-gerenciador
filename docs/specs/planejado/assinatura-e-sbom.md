# Assinatura, lista de componentes e proveniência

> Estado: planejado · Área: operação, núcleo, gerenciador e site

## O que faz

O pacote do projeto sai da Release assinado pelo próprio lançamento e com a lista de componentes (SBOM) dentro dele. O agente só troca de versão se a assinatura confere, além do sha256 de hoje. Na ficha de cada item que roda um pacote do npm, a pessoa vê se o registro declara de onde o pacote foi construído. O hash dos arquivos lidos na varredura é de `planejado/seguranca-fase-2.md` (R1).

## Regras

**Lançamento**
R1. No job `lancar`, depois do `npm pack` e do `SHA256SUMS.txt`, o workflow cria a atestação de proveniência do `.tgz` (`actions/attest-build-provenance`) e põe na Release o arquivo `specialist-agent-<versão>.tgz.sigstore.json`, ao lado do `.tgz` e do `SHA256SUMS.txt`. Só o job `lancar` ganha `id-token: write` e `attestations: write`; a action é fixada pelo commit (`operacao/cadeia-de-suprimentos.md` R10a). Muda `cadeia-de-suprimentos.md` R10d e R13, e `operacao/versao-e-lancamento.md` R11 e R16.
R2. `packages/cli/scripts/empacotar.mjs` grava `dist/sbom.cdx.json`, CycloneDX em JSON: o pacote `specialist-agent@<versão>` e, por componente, `name`, `version`, `purl` e `licenses` de cada pacote de `node_modules` que entrou em algum bundle (os três do esbuild e o da janela), mais cada fonte `OFL-*.txt` com a licença dela. Pacote que só roda no build (`esbuild`, `vite`, `vitest`) não entra. `dist/licencas/TERCEIROS.txt` sai da mesma lista, e não mais de `react`, `react-dom` e `scheduler` fixos. Muda `nucleo/empacotamento.md` R6 e R7.
R3. A Release leva também `specialist-agent-<versão>.sbom.cdx.json`, cópia exata do `package/dist/sbom.cdx.json` do `.tgz`, com a linha dele no `SHA256SUMS.txt`. O job `npm` baixa o SBOM junto, para o `sha256sum -c` continuar conferindo todas as linhas, e publica o mesmo `.tgz` (muda `versao-e-lancamento.md` R12).

**Conferir no agente**
R4. Depois de conferir o sha256 (`gerenciador/atualizacao-do-agente.md` R7) e antes de abrir o `.tgz`, o agente baixa `<url do pacote>.sigstore.json` (mesma regra de endereço, até 1 MB, 15 s) e confere com a biblioteca `sigstore` (dependência nova, versão exata publicada há 7 dias ou mais, empacotada no agente), que traz a raiz de confiança do TUF da Sigstore e a guarda em `~/.specialist-agent/confianca/`: cadeia válida; emissor `https://token.actions.githubusercontent.com`; repositório `Howlks/specialist-gerenciador`; workflow `.github/workflows/lancar-versao.yml`; sha256 da atestação igual ao do arquivo baixado. Qualquer falha: `error`, nada extraído, `versoes/<v>.baixando` apagada (R9 de lá). Só lê e grava na pasta da versão e em `confianca/` (`gerenciador/arquivos-no-disco.md` R1 ganha essa pasta).
R5. Sem o arquivo `.sigstore.json` (resposta de erro) ou sem resposta da Sigstore, o resultado é `error`, sem baixar sem assinatura. `atual.json` não muda e a versão em uso segue.
R6. `AppUpdateState` (`apps/gerenciador/src/shared/types.ts:308`) ganha `motivo`: `sha256`, `assinatura`, `sem-assinatura`, `sem-rede` ou `null`, preenchido só em `error`. A faixa e a linha da Configuração mostram o texto do motivo, em pt e en (muda `atualizacao-do-agente.md` R4 e R12).
R7. Os instaladores `instalar.sh` e `instalar.ps1`, o `npx` e o modo manual não mudam: a primeira instalação segue só pelo sha256 (`cadeia-de-suprimentos.md` R14). O `README.md` (seção Instalar, nos dois idiomas) ensina a conferir o `.tgz` baixado com `gh attestation verify <arquivo> --repo Howlks/specialist-gerenciador`. Muda `cadeia-de-suprimentos.md` R14.

**Ficha do item**
R8. Em `consultarPacote` (`scripts/seguranca-leitura.mjs`, que `planejado/analisar-item-de-fora.md` tira de `scripts/seguranca.mjs:59`), para pacote do npm, lê `versions[<versão consultada>].dist.attestations`: com `provenance.predicateType` começando por `https://slsa.dev/provenance`, o pacote é `declarada`; sem o campo, `ausente`. 404 ou sem resposta: fica o dado anterior. PyPI não tem o campo (não conferido).
R9. Com `declarada`, lê `dist.attestations.url` e guarda `construidoEm`: o `dono/nome` que a proveniência diz (`predicate.buildDefinition.externalParameters.workflow.repository`), sem conferir a assinatura. Se a leitura falha, fica `declarada` sem `construidoEm`.
R10. O catálogo público leva `seg.pacotes`: `{ pacote: "npm:<nome>@<versão>", proveniencia, construidoEm }` para os pacotes do item (os de `operacao/seguranca-do-catalogo.md` R10, até 20). Não muda `seg.nivel`, as 8 verificações, o filtro `seg` nem a trava de risco. Item sem pacote npm não tem o campo. Muda `nucleo/catalogo-formato.md` R5.
R11. A seção Segurança da gaveta, no site e no gerenciador, mostra a camada `pacotes` (a lista de camadas é a de `seguranca-fase-2.md` R14, sem camada nova) com, por pacote, o nome e a versão, e uma linha: "proveniência declarada pelo registro, construído em `<dono/nome>`", "sem proveniência no registro" ou "não conferido". Se `construidoEm` difere do `repo` do item (sem diferença de maiúsculas), soma "repositório diferente do item". O texto diz que a assinatura não foi conferida, não usa "seguro" (`seguranca-fase-2.md` R15) e nenhum botão muda. Muda `site/seguranca-e-selos.md` R5 e `gerenciador/gaveta-e-midia.md` R12.

**Rede e ordem**
R12. Com `SA_NO_NET`, o verificador não consulta o TUF: usa só a raiz guardada em `confianca/`. Sem raiz guardada, o resultado é `error` com `motivo: sem-rede`. Com rede, a raiz é renovada no máximo uma vez por conferência.
R13. O R4 só entra num lançamento depois de existir uma Release com o `.sigstore.json` (R1), conferida com `gh attestation verify`, e com o repositório público. Antes disso, um agente que exige a assinatura recusaria toda Release.

## Arquivos

- `.github/workflows/lancar-versao.yml:77-136` — passo de atestação, permissões do job `lancar`, arquivos da Release (R1, R3); `:157-163` — job `npm` (R3)
- `packages/cli/scripts/empacotar.mjs:71` — SBOM e `TERCEIROS.txt` pela mesma lista (R2)
- `apps/gerenciador/src/agente/atualizacao.ts:103-128` — conferência entre o sha256 e a extração (R4, R5); `apps/gerenciador/src/agente/assinatura.ts` (novo) — baixa o `.sigstore.json`, confere e guarda a raiz em `confianca/` (R4, R12); `apps/gerenciador/package.json` — a biblioteca `sigstore` (R4)
- `apps/gerenciador/src/agente/pacote.ts:19` — regra do endereço, também para o `.sigstore.json` (R4)
- `apps/gerenciador/src/shared/types.ts:308` — `motivo` em `AppUpdateState` (R6); `apps/gerenciador/src/interface/src/features/updates/UpdateBanner.tsx:16` — texto do erro; `apps/gerenciador/src/interface/src/i18n/pt/base.ts` e `en/base.ts`
- `scripts/seguranca-leitura.mjs` — `consultarPacote` (R8, R9); `scripts/catalogo-publico.mjs` — `seg.pacotes` (R10)
- `apps/gerenciador/src/interface/src/features/drawer/SecuritySection.tsx:47`, `apps/web/src/features/seguranca/SecaoSeguranca.tsx:40` — camada `pacotes` (R11)
- `README.md:17` — como conferir o `.tgz` com `gh attestation verify` (R7)

## Testes

- **Lançamento:** `packages/cli/test/sbom.test.ts` (novo) — o SBOM lista só o que entrou nos bundles (pacote falso entra, `esbuild` não) e `TERCEIROS.txt` bate com ele (R2). O workflow não tem teste: o primeiro lançamento confere com `gh attestation verify` e `sha256sum -c` (R1, R3). A ordem do R13 se confere no primeiro lançamento, antes de entrar o R4.
- **Conferir no agente:** `apps/gerenciador/tests/agente/agente.test.ts` — com o verificador trocado por um falso: assinatura boa extrai; ruim, sem arquivo (404) e sem rede dão `error` com o `motivo` de cada um, sem extrair e sem mexer em `atual.json` (R4 a R6). Com `SA_NO_NET` e sem raiz guardada, `motivo: sem-rede` (R12). Uma conferência com bundle real fica fora do teste, por exigir rede.
- **Ficha do item:** `tests/test-seguranca.mjs` — com `fetch` simulado: `declarada` com e sem `construidoEm`, `ausente`, 404 e sem resposta (R8, R9); o catálogo público leva `seg.pacotes` sem mudar `seg.nivel` (R10). `apps/web/test/textos.test.ts` e `apps/gerenciador/tests/agente/textos.test.ts` — textos nos dois idiomas, sem "seguro" (R11).

## Falhas conhecidas

- O pacote só tem sha256, gerado no mesmo job que o arquivo e o feed: `.github/workflows/lancar-versao.yml:120`, `apps/gerenciador/src/agente/atualizacao.ts:111`.
- O job `lancar` tem só `contents: write` e o `npm`, publicado com proveniência, roda só com `SA_NPM=ligado` (`.github/workflows/lancar-versao.yml:32`, `:142`): o `.tgz` da Release hoje não tem atestação.
- `consultarPacote` lê só `dist-tags` e `time` do registro (`scripts/seguranca.mjs:66-68`); `seg` não leva os pacotes (`scripts/catalogo-publico.mjs:15`).
- A lista de `TERCEIROS.txt` é fixa (`packages/cli/scripts/empacotar.mjs:71`) e o bundle Node não tem a lista de componentes.
- O erro de atualização não diz o motivo (`apps/gerenciador/src/agente/atualizacao.ts:126`).
- suspeita: a atestação do GitHub só existe com o repositório público; com ele privado, o passo do R1 falharia (`.github/workflows/lancar-versao.yml`; veja `cadeia-de-suprimentos.md` R10c).
- suspeita: o endereço do feed ainda é o do dono antigo (`scripts/ligar-agente.mjs:17`). A atestação assinada em `Howlks/specialist-gerenciador` não casaria com o repositório que o GitHub redireciona.
- Fora desta spec: o instalador baixar um conferidor à parte, com versão e hash fixos, para a primeira instalação também conferir a assinatura. Sem spec dona ainda; vale para `site/instaladores.md`.
- Fora desta spec: conferir a assinatura do pacote do item antes de rodar `npx` ou `claude mcp add` no plano de instalação, e as atestações do PyPI (PEP 740). Depende de versão exata no comando (`seguranca-fase-2.md` R4) e da biblioteca do R4 desta spec. Sem spec dona ainda.
- Fora desta spec: conferir a assinatura da proveniência do pacote do item no build (hoje o R8 a R11 só mostram o que o registro declara). Sem spec dona ainda; `varredura-de-todo-item.md` é a mais próxima.
