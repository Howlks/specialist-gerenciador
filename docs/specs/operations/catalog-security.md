# Catalog security

> Status: partial · Area: operations

## What it does

Gives each item a seal (`ok`, `atencao`, `risco`) from 8 checks in the build, a daily read of the code and the instructions, and a check of the packages the item runs through `npx` or `uvx`. An item in `risco` becomes advanced use: in the manager and in the terminal it only installs with the advanced use warning accepted; on the site the warning shows but no button is blocked (`site/security-and-seals.md` R11). It leaves the regular packs. The seal says "analyzed", never "safe": a pattern-based read does not catch a well-written attack.

## Rules

R1. The seal is the worst finding: any `risco` gives `risco`; any `atencao` gives `atencao`; otherwise `ok`. An `info` finding does not change the seal.
R2. The manual review in `data/seguranca-revisao.json` (`{ itemId: { nivel, nota, notaEn } }`) overrides the robot, in the seal and in the R14 gate.
R3. The 8 checks (`true`, `false` or `null` = not checked): `origem` (R16); `licenca` (list of open licenses; no license gives `false`, or `null` if official); `manutencao` (`false` if archived or no push for more than 365 days; `null` without a date); `popular` (stars ≥ `config.curadoria.limiteEstrelas`, 500 today); `comunidade` (3 contributors); `oficial` (`true` or `null`, never `false`); `comandos` (`false` with `curl|wget … | sh` or `irm|iwr … | iex` from someone else's site, `sudo`, or deleting `~`, `$HOME`, `/`, `C:\`, `%USERPROFILE%`); `conteudo` (`false` if the scan stored a finding above `info`, package findings included; `null` without a scan or with an error).
R4. The scan reads the kinds `plugin`, `mod`, `skill` and `mcp`: shallow clone of HEAD (up to 180 s), files up to 300 KB, at most 1,500 files and 12 findings per repository, the most serious first. An `info` finding is stored once per kind in the repository; `atencao` and `risco`, once per file.
R5. A repository with the same commit, the same `RULES_VERSION` and no error is skipped. Changing a rule bumps `RULES_VERSION` and redoes everything. `--forcar` scans everything; `--so a,b` only those ids.
R6. If the clone fails and there was a result without an error, the previous result stays (`scripts/security.mjs:198`). Without a previous result, it writes `{ verificadoEm, erro: "clone" }` plus the package findings of the run (R11), which the seal shows; the `conteudo` check stays not checked. A new scan record, with or without an error, starts with the package findings of the previous one, so they survive a rescan with `SA_NO_NET=1` until the package check answers again.
R7. Instructions (`SKILL.md`, `CLAUDE.md`, `AGENTS.md`, `.md` in `agents/`, `commands/`, `skills/`, `.claude/`):

- `injecao` (caution): fixed phrases that tell the model to ignore the instructions. A phrase in quotes does not count.
- `texto-oculto`: direction override or Unicode tags (risk); three or more zero-width characters in a row (caution). A regional flag does not count.
- `instrucao-escondida` (caution): HTML comment with an order for the model (hide something from the user, download, decode).
- `credenciais` (caution): tells the model to read a key or password. A phrase that forbids it does not count.
- `comando-ao-carregar`: `` !`cmd` `` runs when the skill loads (info); with network, a key or `rm` (caution).

R8. Instructions and configuration (`hooks/hooks.json`, `.claude-plugin/plugin.json`, `.mcp.json`): `baixa-e-executa`, only with a real address on the line and without a phrase that forbids it. A known installer or a home address (R16) is `info`; from another site, caution. A plugin with `hooks/hooks.json` or a `plugin.json` with `"hooks"` gets `hooks` (info).
R9. Code (`.sh .bash .zsh .ps1 .psm1 .bat .cmd .py .js .mjs .cjs .ts`, outside `node_modules`, `dist`, `build`, `vendor`, `test(s)`, `__tests__`, `example(s)`, `fixtures`, `doc(s)` and `.github`) and configuration: `credenciais` (caution, only on the line that reads the file: `cat`, `readFile`, `open(`, `cp`…), `envia-dados` (risk), `apaga-arquivos` (risk), `ofuscado` (risk), `telemetria` (info). A comment line does not count. `.tsx` and `.jsx` are not read.
R10. Packages: the ones from `npx`, `bunx`, `pnpm dlx` and `uvx` in the install commands of every catalog item and in the `mcpServers` of the scanned `.mcp.json`, `hooks/hooks.json` and `.claude-plugin/plugin.json`. A local path is left out; a git address is left out in `uvx --from`.
R11. On every run, even without a new commit, up to 20 packages per repository are checked (a package past the limit keeps its previous findings) in the registry (npm, PyPI) and in OSV, at the pinned version or the latest:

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

## Files

- `scripts/security-rules.mjs` — `checkInstallation`, `buildSecurity`, `scanFile`, `packagesOf`, `packagesInFile`, `packageFindings`, `hookFindings`
- `scripts/security.mjs` — `scanRepo`, `queryPackage`, `checkPackages`, `conferir`
- `scripts/public-catalog.mjs` — `sealOf`, `gateRisk`, `effectiveLevel`, `noRisk`
- `.github/workflows/seguranca.yml` — scheduled or manual run (writes) and pull request (refuses risk)
- `apps/web/src/lib/i18n/texts/security.ts`, `apps/gerenciador/src/interface/src/i18n/*/base.ts` (key `sega.<id>`) — text of each finding

## Tests

- `tests/test-security.mjs` — install rules, instructions, download and run, packages (a package with no answer keeps its findings; a clone error keeps the package findings), risk gate (pack with more than one item, and a pack with all items at risk), seal
- `apps/web/test/texts.test.ts` — the 22 ids in `apps/web/src/lib/i18n/security-ids.ts` have text on the site

## Known failures

- `npx` does not strip a git address: `npx -y github:dono/repo` becomes `npm:github` and `npx git+https://…` becomes `npm:git` (`scripts/security-rules.mjs:257`).
- suspected: an item that is already advanced and at risk does not show the default risk warning (`scripts/public-catalog.mjs:30`).
- The text test compares against a hand-made copy of the ids (`apps/web/src/lib/i18n/security-ids.ts`), not against `FINDING_LEVEL`; no test checks the manager's `sega.<id>` keys.
- The scanned `commit` is not the installed one: the install takes the HEAD of the day. See `planned/security-phase-2.md`.
- The agent does not check the "li os avisos" mark (read-the-warnings check): whoever calls `install` with the window key installs an advanced item (`apps/gerenciador/src/agente/rpc.ts:113`).
- No spec for the operating limits: 3 scans in parallel and 30 s for `ls-remote` and for each `cat-file` (`scripts/security.mjs:87`, `:113`, `:212`).
- Not checked: prompt injection in natural language, what a hook's script does beyond the patterns, typosquatting, secrets, owner change, package signing and provenance, OpenSSF Scorecard.
- Not read: code of `app`, `lib` and `cli`; files above 300 KB; binaries; `.rb`, `.go`, `.rs`, `.php`; `postinstall`.
- Only the first occurrence of each pattern per file is recorded.
