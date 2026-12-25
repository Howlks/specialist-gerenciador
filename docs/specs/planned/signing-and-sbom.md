# Signing, SBOM and provenance

> Status: partial · Area: operations, core, manager and site

## What it does

What is still missing after the signed releases: requiring the signature, the SBOM as a file of its own in the Release and a signature of the catalog itself.

## Rules

**Built, with the rule in its area**
R1. The Release carries the build provenance attestation of the `.tgz`: `operations/versioning-and-release.md` R8, R11 and R16.
R2. `dist/sbom.cdx.json` in the package and `TERCEIROS.txt` from the same list: `core/packaging.md` R6.
R4. The agent checks the attestation before it opens the package, says when it cannot, and `README.md` teaches the check with `gh attestation verify`: `manager/agent-self-update.md` R18 to R21.
R8. The origin of the npm packages on the item card: `operations/package-provenance.md`.

**To do**
R3. The Release also carries `specialist-agent-<versão>.sbom.cdx.json`, an exact copy of `package/dist/sbom.cdx.json` from the `.tgz`, with its line in `SHA256SUMS.txt`. The `npm` job downloads the SBOM too, so `sha256sum -c` keeps checking every line, and publishes the same `.tgz` (changes `versioning-and-release.md` R12).
R5. The agent refuses a Release without the signature file (`manager/agent-self-update.md` R19 changes from "goes on" to `failure: 'signature'`). It only goes in after a signed Release is out, checked with `gh attestation verify` and installed by an agent through the self-update. An agent only updates to a newer version, and every version after the first signed one is signed, so the old Releases do not matter to it.
R14. A later stage signs the catalog itself: `catalog/catalog.json` gets a signature made with a key kept outside the site (minisign or ed25519), and the public key is built into the terminal and the agent, which refuse a downloaded catalog without a valid signature. Until then the site is the trust root for the catalog (`core/catalog-validate-download.md` R20); key custody is the real cost of this stage.

## Files

- `.github/workflows/lancar-versao.yml` — Release files and the `npm` job (R3)
- `apps/manager/src/agent/signing.ts` — `checkSignature`, where a missing file is accepted (R5)

## Tests

- R5: the case "a Release without it is absent" of `apps/manager/tests/agent/signing.test.ts` changes to a refusal.

## Known failures

- The signing job has never run: a workflow is only proven by its first release. Until then nobody has checked an attestation of this project, only one of another public project (`manager/agent-self-update.md`, "Tests").
- If the repository is renamed or moves to another owner, the signer's address changes and installed agents refuse the next release (`RELEASE_IDENTITY`): the new address has to go out in a release before the move.
- Outside this spec: the installer downloading a separate verifier, with a pinned version and hash, so the first install also checks the signature. No owning spec yet; it applies to `site/installers.md`.
- Outside this spec: checking the signature of the item's package before running `npx` or `claude mcp add` in the install plan, and PyPI attestations (PEP 740). Depends on an exact version in the command (`security-phase-2.md` R4). No owning spec yet.
