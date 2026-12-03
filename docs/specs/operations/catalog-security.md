# Catalog security

> Status: partial · Area: operations

## What it does

Gives each item a seal (`ok`, `atencao`, `risco`) from 8 checks in the build, a daily read of the code and the instructions, and a check of the packages the item runs through `npx` or `uvx`. An item in `risco` becomes advanced use: in the manager and in the terminal it only installs with the advanced use warning accepted; on the site the warning shows but no button is blocked (`site/security-and-seals.md` R11). It leaves the regular packs. The seal says "analyzed", never "safe": a pattern-based read does not catch a well-written attack. It does not check natural-language prompt injection, what a hook's script does beyond the patterns, typosquatting, secrets, an owner change or the OpenSSF Scorecard; package provenance is in `planned/signing-and-sbom.md`, the code of `app`, `lib` and `cli`, other languages, binaries and `postinstall` in `planned/full-catalog-scan.md`, and the installed commit in `planned/security-phase-2.md`.

## Rules

R1. The seal is the worst finding: any `risco` gives `risco`; any `atencao` gives `atencao`; otherwise `ok`. An `info` finding does not change the seal.
R2. The manual review in `data/seguranca-revisao.json` (`{ itemId: { nivel, nota, notaEn } }`) overrides the robot, in the seal and in the R14 gate.
R3. The 8 checks (`true`, `false` or `null` = not checked): `origem` (R16); `licenca` (list of open licenses; no license gives `false`, or `null` if official); `manutencao` (`false` if archived or no push for more than 365 days; `null` without a date); `popular` (stars ≥ `config.curadoria.limiteEstrelas`, 500 today); `comunidade` (3 contributors); `oficial` (`true` or `null`, never `false`); `comandos` (`false` with `curl|wget … | sh` or `irm|iwr … | iex` from someone else's site, `sudo`, or deleting `~`, `$HOME`, `/`, `C:\`, `%USERPROFILE%`); `conteudo` (`false` if the scan stored a finding above `info`, package findings included; `null` without a scan or with an error).
R4. The scan reads the kinds `plugin`, `mod`, `skill` and `mcp`: shallow clone of HEAD (up to 180 s), files up to 300 KB, at most 1,500 files and 12 findings per repository, the most serious first. An `info` finding is stored once per kind in the repository; `atencao` and `risco`, once per file. Each pattern is recorded once per file, at the first line that matches: the level is fixed per finding id, so a later line would not raise the seal.
R5. A repository with the same commit, the same `RULES_VERSION` and no error is skipped. Changing a rule bumps `RULES_VERSION` and redoes everything. `--forcar` scans everything; `--so a,b` only those ids.
R6. If the clone fails and there was a result without an error, the previous result stays (`scripts/security.mjs:192`). Without a previous result, it writes `{ verificadoEm, erro: "clone" }` plus the package findings of the run (R11), which the seal shows; the `conteudo` check stays not checked. A new scan record starts with the package findings of the previous one whose package the repository still cites (in its scanned files or in an install command of one of its items), so they survive a rescan with `SA_NO_NET=1` until the package check answers again; the finding of a package no longer cited goes. A record with a clone error keeps them all (`scripts/security-rules.mjs:364`).
R7. Instructions (`SKILL.md`, `CLAUDE.md`, `AGENTS.md`, `.md` in `agents/`, `commands/`, `skills/`, `.claude/`):

- `injecao` (caution): fixed phrases that tell the model to ignore the instructions. A phrase in quotes does not count.
- `texto-oculto`: direction override or Unicode tags (risk); three or more zero-width characters in a row (caution). A regional flag does not count.
- `instrucao-escondida` (caution): HTML comment with an order for the model (hide something from the user, download, decode).
- `credenciais` (caution): tells the model to read a key or password. A phrase that forbids it does not count.
- `comando-ao-carregar`: `` !`cmd` `` runs when the skill loads (info); with network, a key or `rm` (caution).

R8. Instructions and configuration (`hooks/hooks.json`, `.claude-plugin/plugin.json`, `.mcp.json`): `baixa-e-executa`, only with a real address on the line and without a phrase that forbids it. A known installer or a home address (R16) is `info`; from another site, caution. A plugin with `hooks/hooks.json` or a `plugin.json` with `"hooks"` gets `hooks` (info).
R9. Code (`.sh .bash .zsh .ps1 .psm1 .bat .cmd .py .js .mjs .cjs .ts`, outside `node_modules`, `dist`, `build`, `vendor`, `test(s)`, `__tests__`, `example(s)`, `fixtures`, `doc(s)` and `.github`) and configuration: `credenciais` (caution, only on the line that reads the file: `cat`, `readFile`, `open(`, `cp`…), `envia-dados` (risk), `apaga-arquivos` (risk), `ofuscado` (risk), `telemetria` (info). A comment line does not count. `.tsx` and `.jsx` are not read.
R10. Packages: the ones from `npx`, `bunx`, `pnpm dlx` and `uvx` in the install commands of every catalog item and in the `mcpServers` of the scanned `.mcp.json`, `hooks/hooks.json` and `.claude-plugin/plugin.json`. A local path and a git or URL address (`github:owner/repo`, `git+https://…`, `https://…`, `owner/repo`) are left out, in `npx`, `bunx`, `pnpm dlx` and `uvx` (also in `uvx --from`).
R11. On every run, even without a new commit, up to 20 packages per repository are checked in the registry (npm, PyPI) and in OSV, at the pinned version or the latest. A package past the limit keeps its previous findings. The packages of a repository are those of the install commands of all its catalog items (with `--so`, of every repository that has a selected item) plus those of its scanned files. A repository whose record still has package findings is checked even with no package left, so those findings go (`scripts/security-rules.mjs:351`). The findings:

- `pacote-inexistente` (risk): the name does not exist in the registry.
- `pacote-malicioso` (risk): a `MAL-` advisory in OSV.
- `pacote-vulneravel` (caution): another known vulnerability; stores up to 5 ids.
- `pacote-recente`: package created less than 30 days ago (caution); version less than 7 days old (info).

R12. A registry or OSV with no answer in 15 s marks nothing new on this run, and the previous findings of that package stay; a package that answers replaces its findings. `SA_NO_NET=1` skips the packages.
R13. Result in `data/seguranca.json`, per repository: `verificadoEm`, `commit` (12 hex), `regras`, `achados` and `pacotes`, or `erro`. The public catalog goes out without `trecho` and without `linha`; without a scan, `verificadoEm` is the stats date. An item of another kind (program, library) brings only the package findings to the seal.
R14. In the build, an item with effective seal `risco` gets `avancado: 1` and the default risk warning; an item that was already advanced keeps its own warning. The item leaves the packs that are not advanced use when another item is left in the pack; a pack whose items are all at risk becomes advanced use with the default risk warning, keeping its items and its id. The manager and the terminal ask for acceptance for an advanced item or pack; the site shows the warning.
R15. `--falhar-em-risco` does not write: it builds the seal and exits with an error if any item is at risk. It runs on the pull request that touches `data/catalogo.json`, `data/seguranca-revisao.json`, `scripts/security*.mjs` or `scripts/public-catalog.mjs`, after `tests/test-security.mjs`.
R16. Build findings: `script-internet` (info from home; caution from another site), `sudo` (caution), `apaga-arquivos` (risk), `sem-licenca` (caution; info if official), `nao-comercial` (info), `arquivado` (risk), `parado` (caution) and `novo` (caution: not official and below the star threshold). Home is a domain with the owner's or project's name, `<dono>.github.io`, and `github.com` or `raw.githubusercontent.com` of the owner or of `anthropics`; `origem` also accepts `marketplace add` from the owner or from `anthropics`, and `@claude-plugins-official`.
R17. The scheduled run (every day, 07:37 UTC) only runs with the variable `SA_AUTOMACAO=ligada`; the manual one (`workflow_dispatch`) always runs. Both scan, run `scripts/build.mjs`, and commit and push `data/seguranca.json` and `catalog/`.
R18. The scan runs three repositories at a time. `git ls-remote` and each `git cat-file` have a 30 s limit; a file whose read times out is skipped.

## Files

- `scripts/security-rules.mjs` — `FINDING_IDS` (`:381`, every finding id, from `FINDING_LEVEL`), `checkInstallation`, `buildSecurity`, `scanFile`, `packagesOf`, `packagesInFile`, `packageFindings`, `hookFindings`, `packagesByRepo`, `rescanRecord`
- `scripts/security.mjs` — `scanRepo`, `queryPackage`, `checkPackages`, `conferir`
- `scripts/public-catalog.mjs` — `sealOf`, `gateRisk`, `effectiveLevel`, `noRisk`
- `.github/workflows/seguranca.yml` — scheduled or manual run (writes) and pull request (refuses risk)
- `apps/web/src/lib/i18n/texts/security.ts`, `apps/manager/src/interface/src/i18n/*/base.ts` (key `sega.<id>`) — text of each finding

## Tests

- `tests/test-security.mjs` — install rules, instructions, download and run, packages (a git or URL address is not a package; a package with no answer keeps its findings; a clone error keeps the package findings; a package no longer cited loses its findings: `tests/test-security.mjs:217`), risk gate (pack with more than one item, and a pack with all items at risk), seal
- `apps/web/test/texts.test.ts` — the 22 ids in `apps/web/src/lib/i18n/security-ids.ts` have text on the site
- `apps/manager/tests/agent/texts.test.ts` — every `FINDING_IDS` id has a `sega.<id>` text and every check of `CHECKS` a `segc.<id>` text in the manager, in Portuguese and English, and no other
- `apps/manager/tests/agent/confirmation.test.ts:166` — the agent refuses to install an advanced item without the "li os avisos" mark, even with the window key (R14)

## Known failures

- The site's text test compares against a hand-made copy of the ids (`apps/web/src/lib/i18n/security-ids.ts`), not against `FINDING_IDS`. The manager side is tested.
