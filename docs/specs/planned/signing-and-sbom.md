# Signing, SBOM and provenance

> Status: planned · Area: operations, core, manager and site

## What it does

The project package leaves the Release signed by the release run itself and with the SBOM inside it. The agent only switches versions if the signature checks out, in addition to today's sha256. On the card of each item that runs an npm package, the user sees whether the registry declares where the package was built from. The hash of the files read in the scan belongs to `planned/security-phase-2.md` (R1).

## Rules

**Release**
R1. In the `lancar` job, after `npm pack` and `SHA256SUMS.txt`, the workflow creates the provenance attestation of the `.tgz` (`actions/attest-build-provenance`) and puts in the Release the file `specialist-agent-<versão>.tgz.sigstore.json`, next to the `.tgz` and `SHA256SUMS.txt`. Only the `lancar` job gets `id-token: write` and `attestations: write`; the action is pinned by commit (`operations/supply-chain.md` R10a). Changes `supply-chain.md` R10d and R13, and `operations/versioning-and-release.md` R11 and R16.
R2. `packages/cli/scripts/package.mjs` writes `dist/sbom.cdx.json`, CycloneDX in JSON: the package `specialist-agent@<versão>` and, per component, `name`, `version`, `purl` and `licenses` of each `node_modules` package that went into some bundle (the three from esbuild and the window's), plus each `OFL-*.txt` font with its license. A package that only runs at build time (`esbuild`, `vite`, `vitest`) is not included. `dist/licencas/TERCEIROS.txt` comes from the same list, and no longer from a fixed `react`, `react-dom` and `scheduler`. Changes `core/packaging.md` R6 and R7.
R3. The Release also carries `specialist-agent-<versão>.sbom.cdx.json`, an exact copy of `package/dist/sbom.cdx.json` from the `.tgz`, with its line in `SHA256SUMS.txt`. The `npm` job downloads the SBOM too, so `sha256sum -c` keeps checking every line, and publishes the same `.tgz` (changes `versioning-and-release.md` R12).

**Check in the agent**
R4. After checking the sha256 (`manager/agent-self-update.md` R7) and before opening the `.tgz`, the agent downloads `<url do pacote>.sigstore.json` (same address rule, up to 1 MB, 15 s) and checks it with the `sigstore` library (new dependency, exact version published 7 days ago or more, bundled in the agent), which brings Sigstore's TUF trust root and keeps it in `~/.specialist-agent/confianca/`: valid chain; issuer `https://token.actions.githubusercontent.com`; repository `Howlks/specialist-gerenciador`; workflow `.github/workflows/lancar-versao.yml`; sha256 of the attestation equal to that of the downloaded file. Any failure: `error`, nothing extracted, `versoes/<v>.baixando` deleted (R9 there). It only reads and writes in the version folder and in `confianca/` (`manager/files-on-disk.md` R1 gets this folder).
R5. Without the `.sigstore.json` file (error response) or with no response from Sigstore, the result is `error`, with no unsigned download. `atual.json` does not change and the version in use stays.
R6. `AppUpdateState` (`apps/gerenciador/src/shared/types.ts:308`) gets `motivo`: `sha256`, `assinatura`, `sem-assinatura`, `sem-rede` or `null`, filled only on `error`. The banner and the Settings line show the reason text, in pt and en (changes `agent-self-update.md` R4 and R12).
R7. The installers `instalar.sh` and `instalar.ps1`, `npx` and the manual mode do not change: the first install still relies only on the sha256 (`supply-chain.md` R14). `README.md` (Install section, in both languages) teaches how to check the downloaded `.tgz` with `gh attestation verify <arquivo> --repo Howlks/specialist-gerenciador`. Changes `supply-chain.md` R14.

**Item card**
R8. In `queryPackage` (`scripts/seguranca-leitura.mjs`, which `planned/analyze-outside-item.md` extracts from `scripts/security.mjs:58`), for an npm package, it reads `versions[<versão consultada>].dist.attestations`: with `provenance.predicateType` starting with `https://slsa.dev/provenance`, the package is `declarada`; without the field, `ausente`. 404 or no response: the previous data stays. PyPI does not have the field (not checked).
R9. With `declarada`, it reads `dist.attestations.url` and keeps `construidoEm`: the `dono/nome` the provenance states (`predicate.buildDefinition.externalParameters.workflow.repository`), without checking the signature. If the read fails, it stays `declarada` without `construidoEm`.
R10. The public catalog carries `seg.pacotes`: `{ pacote: "npm:<nome>@<versão>", proveniencia, construidoEm }` for the item's packages (those of `operations/catalog-security.md` R10, up to 20). It does not change `seg.nivel`, the 8 checks, the `seg` filter or the risk gate. An item without an npm package does not have the field. Changes `core/catalog-format.md` R5.
R11. The drawer's Security section, on the site and in the manager, shows the `pacotes` layer (the list of layers is that of `security-phase-2.md` R14, no new layer) with, per package, the name and version, and one line: "proveniência declarada pelo registro, construído em `<dono/nome>`", "sem proveniência no registro" or "não conferido". If `construidoEm` differs from the item's `repo` (case-insensitive), it adds "repositório diferente do item". The text says the signature was not checked, does not use "seguro" (`security-phase-2.md` R15) and no button changes. Changes `site/security-and-seals.md` R5 and `manager/drawer-and-media.md` R12.

**Network and order**
R12. With `SA_NO_NET`, the verifier does not query TUF: it uses only the root stored in `confianca/`. With no stored root, the result is `error` with `motivo: sem-rede`. With network, the root is refreshed at most once per check.
R13. R4 only goes into a release after a Release exists with the `.sigstore.json` (R1), checked with `gh attestation verify`, and with the repository public. Before that, an agent that requires the signature would reject every Release.

**Catalog (later)**
R14. A later stage signs the catalog itself: `catalog/catalog.json` gets a signature made with a key kept outside the site (minisign or ed25519), and the public key is built into the terminal and the agent, which refuse a downloaded catalog without a valid signature. Until then the site is the trust root for the catalog (`core/catalog-validate-download.md` R20); key custody is the real cost of this stage.

## Files

- `.github/workflows/lancar-versao.yml:124-197` — attestation step, `lancar` job permissions, Release files (R1, R3); `:219-225` — the `npm` job (R3)
- `packages/cli/scripts/package.mjs:79` — SBOM and `TERCEIROS.txt` from the same list (R2)
- `apps/gerenciador/src/agente/atualizacao.ts:103-128` — check between the sha256 and the extraction (R4, R5); `apps/gerenciador/src/agente/assinatura.ts` (new) — downloads the `.sigstore.json`, checks it and stores the root in `confianca/` (R4, R12); `apps/gerenciador/package.json` — the `sigstore` library (R4)
- `apps/gerenciador/src/agente/pacote.ts:19` — address rule, also for the `.sigstore.json` (R4)
- `apps/gerenciador/src/shared/types.ts:308` — `motivo` in `AppUpdateState` (R6); `apps/gerenciador/src/interface/src/features/updates/UpdateBanner.tsx:16` — error text; `apps/gerenciador/src/interface/src/i18n/pt/base.ts` and `en/base.ts`
- `scripts/seguranca-leitura.mjs` — `queryPackage` (R8, R9); `scripts/public-catalog.mjs` — `seg.pacotes` (R10)
- `apps/gerenciador/src/interface/src/features/drawer/SecuritySection.tsx:47`, `apps/web/src/features/security/SecuritySection.tsx:40` — `pacotes` layer (R11)
- `README.md:17` — how to check the `.tgz` with `gh attestation verify` (R7)

## Tests

- **Release:** `packages/cli/test/sbom.test.ts` (new) — the SBOM lists only what went into the bundles (a fake package goes in, `esbuild` does not) and `TERCEIROS.txt` matches it (R2). The workflow has no test: the first release checks with `gh attestation verify` and `sha256sum -c` (R1, R3). The order of R13 is checked on the first release, before R4 goes in.
- **Check in the agent:** `apps/gerenciador/tests/agente/agente.test.ts` — with the verifier replaced by a fake: a good signature extracts; bad, no file (404) and no network give `error` with each one's `motivo`, without extracting and without touching `atual.json` (R4 to R6). With `SA_NO_NET` and no stored root, `motivo: sem-rede` (R12). A check with a real bundle stays out of the test, since it needs network.
- **Item card:** `tests/test-security.mjs` — with a simulated `fetch`: `declarada` with and without `construidoEm`, `ausente`, 404 and no response (R8, R9); the public catalog carries `seg.pacotes` without changing `seg.nivel` (R10). `apps/web/test/texts.test.ts` and `apps/gerenciador/tests/agente/textos.test.ts` — texts in both languages, without "seguro" (R11).

## Known failures

- The package only has a sha256, generated in the same run as the file (job `pacote`, `.github/workflows/lancar-versao.yml:90`) and written to the feed by the `lancar` job (`:183`): `apps/gerenciador/src/agente/atualizacao.ts:111`.
- The `lancar` job has only `contents: write` and the `npm` job, published with provenance, only runs with `SA_NPM=ligado` (`.github/workflows/lancar-versao.yml:35`, `:203`): the Release's `.tgz` has no attestation today.
- `queryPackage` only reads `dist-tags` and `time` from the registry (`scripts/security.mjs:65-67`); `seg` does not carry the packages (`scripts/public-catalog.mjs:15`).
- The package has no SBOM. `TERCEIROS.txt` already comes from the modules both builds report (`packages/cli/scripts/package.mjs:79`), the list the SBOM can reuse.
- The update error does not say the reason (`apps/gerenciador/src/agente/atualizacao.ts:126`).
- suspected: the GitHub attestation only exists with a public repository; with it private, the step of R1 would fail (`.github/workflows/lancar-versao.yml`; see `supply-chain.md` R10c).
- suspected: the feed address is still the old owner's (`scripts/link-agent-release.mjs:17`). The attestation signed in `Howlks/specialist-gerenciador` would not match the repository GitHub redirects to.
- Outside this spec: the installer downloading a separate verifier, with a pinned version and hash, so the first install also checks the signature. No owning spec yet; it applies to `site/installers.md`.
- Outside this spec: checking the signature of the item's package before running `npx` or `claude mcp add` in the install plan, and PyPI attestations (PEP 740). Depends on an exact version in the command (`security-phase-2.md` R4) and on the library of R4 of this spec. No owning spec yet.
- Outside this spec: checking the signature of the item package's provenance at build time (today R8 to R11 only show what the registry declares). No owning spec yet; `full-catalog-scan.md` is the closest.
