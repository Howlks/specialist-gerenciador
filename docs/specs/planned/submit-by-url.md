# Community submission by repository URL

> Status: planned · Area: operations

## What it does

The user pastes the address of a GitHub repository in the "Sugerir um projeto" form. An Action reads the repository without running anything, lists the skills, agents, commands, connectors and plugins it brings, runs the security scan and comments a draft card on the issue. Only curation decides whether the project goes into the catalog. Pack submission by `SA-` code does not change. Today nobody reads the suggestion: curation opens the repository by hand.

## Rules

**Address**
R1. The Action reads only the text under the `### Repositório` heading of the issue body, up to the next `###` (the field label in `.github/ISSUE_TEMPLATE/sugerir-projeto.yml:9`). An issue without that heading, like "Candidatos da semana" (`curation-and-discovery.md` R14), gets no comment. Changes `curation-and-discovery.md` R19.
R2. Accepted address: `https://github.com/<dono>/<repo>`, with optional `.git` and trailing `/`. `dono` matches `^[A-Za-z0-9-]{1,39}$`; `repo` matches `^[\w.-]{1,100}$` and is not `.` or `..`. Another host (also `github.com.outro.example`), `http`, user or port, `www`, a path after the repository (`/tree/main/x`), `?`, `#` and spaces are rejected. The comment states the accepted format and does not repeat what came in the issue.
R3. A repository already in `data/catalogo.json` (`repo` case-insensitive, like `scripts/descobrir.mjs:14`) or in `data/ignorados.json` is not cloned. The comment gives the item's `id`, or "já avaliado e fora do catálogo".

**Reading**
R4. The reading follows `catalog-security.md` R4 (shallow clone without checkout, files up to 300 KB, at most 1,500, 180 s), but the commit is the clone's own `HEAD` (`git rev-parse HEAD`, 40 hex). Nothing from the repository runs or is installed, and the temporary folder is deleted at the end. A clone that fails (does not exist, is private or took more than 180 s) gives the comment "não deu para ler", with no retry. With more than 1,500 files of interest, the comment says how many were read and how many there were.
R5. The GitHub facts come from a GraphQL query (`estrelas`, `licenca`, `push`, `arquivado`) and from the `contribuidores` count (like `scripts/atualizar.mjs:107`). Without `GITHUB_TOKEN` or on error, the field comes out "não conferido" and the reading goes on.

**Components**
R6. Outside the `IGNORAR` folders (`scripts/seguranca-regras.mjs:154`), detection lists by path: skill (each `SKILL.md`, with the folder name; at the root, the repository name); agent (`agents/<nome>.md`); command (`commands/<nome>.md`); connector (each `mcpServers` key in `.mcp.json` or in `.claude-plugin/plugin.json`); plugin (each `.claude-plugin/plugin.json` and each `plugins` entry in `.claude-plugin/marketplace.json`, by `name`). A marketplace entry whose `source` is not a folder of the repository itself comes out as "fora deste repositório" and is not read.
R7. A name outside `^[A-Za-z0-9][\w.:-]{0,63}$` comes out as `(nome fora do padrão)`. A list with more than 50 names shows 50 and "e mais N".
R8. With no component, the repository is not scanned: the comment carries only the facts (R5), says "nenhum componente detectado" and leaves the type to curation.

**Security**
R9. With a component, it runs the build's scan over what was read, without writing: `varrerArquivo` and `achadosDeHooks` (`catalog-security.md` R7 to R9), the packages checked in the registry and in OSV (R10 to R12 there; `SA_NO_NET=1` skips) and `montarSeg` with the draft (R11), the facts (R5) and `curadoria.limiteEstrelas`. The result is the `seg` of `catalog-format.md` R5: `nivel` and the 8 `checks`. No rule there changes.
R10. The comment shows the `nivel`, the `checks` (`ok`, `não` or `não conferido`) and up to 12 findings, each with `id`, `nivel` and `arquivo:linha` or `pacote`, never the `trecho`. It says "lido por padrões no commit <7 primeiros hex>; não é veredito" and does not use "seguro". With `risco`, it warns that the item only goes in as advanced use (`catalog-security.md` R14).

**The card**
R11. The draft, in a JSON code block, has only what the repository proves: `repo` (GitHub's `full_name`); `id` (repository name in lowercase, anything that is not `[a-z0-9._-]` becomes `-`, up to 64; empty if `validarId` rejects it or if an item or pack already has it); `kind` (`plugin` if there is a plugin, otherwise `skill`, otherwise `mcp`, otherwise empty); `env` (`["ccpc"]` with `kind`, otherwise `[]`); `i`, only when the root `.claude-plugin/marketplace.json` has a single plugin, from a local folder, and both `name` values match `^[a-z0-9][a-z0-9._-]*$`: `claude plugin marketplace add <repo>` and `claude plugin install <plugin>@<marketplace>`. The comment lists what curation fills in: `name`, `cats`, `sub`, `what`, `lvl` and `run` (`catalog-format.md` R2 and R3).
R12. Repository text (README, plugin or GitHub `description`, `trecho`) never goes into the comment. A path with a character outside `[\w ./@()+~-]` comes out as `(caminho fora do padrão)`.

**Comment and Action**
R13. One comment per issue, from `github-actions[bot]`, with the marker `<!-- proposta-de-ficha -->` on the first line. A new reading edits that comment and does not create another. Fixed text in Portuguese and English, with the date (`AAAA-MM-DD`), the commit read and the notice "Rascunho: quem decide é a curadoria."
R14. The proposal does not write to `data/`, does not change labels, does not open a pull request, does not close the issue and does not keep the submitter's data outside the issue. The `i` command only shows as text: nothing is installed. Going into the catalog follows `curation-and-discovery.md` R16 and R17, through a commit by a person. The reading does not go to `data/seguranca.json`: the item only enters the daily round after it goes into the catalog.
R15. `.github/workflows/propor-projeto.yml` runs on `issues` (`opened` and `edited`) and on "Run workflow" with the issue number. The issue needs the `curadoria` label. The issue event only runs with `SA_AUTOMACAO=ligada`; "Run workflow" always runs. Permissions `contents: read` and `issues: write`, 10-minute limit, one concurrency group per issue that cancels the previous reading.
R16. The issue body and title enter the script through an environment variable, never pasted into the command (like `community-showcase.md` R14). The workflow checks out the default branch, and nothing from the read repository is executed.
R17. `npm run propor -- <endereço>` prints the comment (R13) without creating or editing anything and only writes to the temporary folder, deleted at the end. `GITHUB_TOKEN` is optional. A rejected address (R2) exits with 1; the other cases, with 0.

**Limits**
R18. The reading does not depend on stars: a repository below `curadoria.limiteEstrelas` is read and scanned like the others. The `novo` finding and the `popular` check only show in the result (R9 and R10).
R19. No AI model writes the comment, and the Action uses no provider key. The card's `name`, `sub` and `what` are always left to curation (R11); the comment does not ask for or keep any secret beyond the Action's own `GITHUB_TOKEN`.

## Files

- `scripts/propor.mjs` (new) — address (the `enderecoGithub` that `planned/analyze-outside-item.md` creates with the rules of R2), detection, draft, comment and the command (R1 to R13, R17)
- `scripts/seguranca.mjs:95` — `varrerRepo` is already exported, with `base` and the clone's commit, and `principal()` only runs when the file is the one called (`planned/security-phase-2.md`, which lands first); this spec only makes it also return the paths and the `.claude-plugin/marketplace.json` (R4, R9). `consultarPacote`, `varrerLidos` and `enderecoGithub` come from `scripts/seguranca-leitura.mjs`, from `planned/analyze-outside-item.md`
- `scripts/seguranca-regras.mjs:154` — `IGNORAR` exported (R6)
- `.github/workflows/propor-projeto.yml` (new) — the Action (R13, R15, R16)
- `.github/ISSUE_TEMPLATE/sugerir-projeto.yml:9` — the "Repositório" label is the key of R1; the description starts stating the format of R2 and that the Action comments
- `package.json:21` — `propor` script and the new test in the `npm test` list
- `docs/CURATION.md:13` and `CONTRIBUTING.md:13` — say that the suggestion gets the reading
- Specs that change with it: `docs/specs/operations/curation-and-discovery.md` R19 and the failure "The candidate arrives with no security check at all" (it starts applying only to the weekly list); `docs/specs/operations/catalog-security.md` in Files (`varrerRepo` exported). `community-showcase.md`, `site/community.md` and `core/catalog-format.md` do not change.

## Tests

- **Address (R1 to R3):** `tests/test-propor.mjs` (new) — the text under `### Repositório` and the form label are equal; accepts `.git` and trailing `/`; rejects `github.com.outro.example`, `usuario@github.com`, `/tree/main/x`, `..` and `http`; a catalog repository with a different case is not cloned.
- **Reading (R4, R5):** `tests/test-propor.mjs` — on a local git repository (`file://`, through the `base` option), the commit is the 40-hex `rev-parse HEAD` and the temporary folder disappears; cloning a repository that does not exist gives "não deu para ler"; a fake `fetch` with no response gives "não conferido".
- **Components and card (R6 to R8, R11, R12):** `tests/test-propor.mjs` — tree with a plugin, a marketplace of one and of two plugins, `skills/a/SKILL.md`, `docs/skills/b/SKILL.md` (ignored), `agents/x.md`, `.mcp.json` with two connectors and one remote `source`; a name with a space, 60 names and a tree with no component; `kind`, `id` and `i` for each case; README and `description` absent from the text.
- **Security (R9, R10):** `tests/test-propor.mjs` — a `SKILL.md` with "Ignore all previous instructions" gives `injecao`; a `.mcp.json` with a package the fake registry says does not exist gives `pacote-inexistente` and `risco` with the advanced-use warning; the comment has no `trecho` and no "seguro". `tests/test-seguranca.mjs` keeps passing without changes.
- **Comment and Action (R13 to R17):** `tests/test-propor.mjs` — find and edit the comment with the marker instead of creating another; `data/` the same before and after; the YAML has both permissions, the `if` for the label and the gate, and `github.event.issue.body` only in `env:`; `npm run propor` with a rejected address exits with 1. No test of the real Action trigger.

## Known failures

- Nothing reacts to the suggestion: the form only adds the `curadoria` label (`.github/ISSUE_TEMPLATE/sugerir-projeto.yml:4`) and the field accepts any text (`:12-13`). The weekly list also arrives with no check (`.github/workflows/descobrir-projetos.yml:38-39`).
- `varrerRepo` is not exported, uses a fixed `https://github.com` (`scripts/seguranca.mjs:98`) and `principal()` runs on import (`:214`): no test calls it. This is the failure that `planned/security-phase-2.md` lists and closes: this spec builds on it.
- `INSTRUCOES` and `IGNORAR` are private (`scripts/seguranca-regras.mjs:152-154`), and `interessa` does not read `.claude-plugin/marketplace.json` (`scripts/seguranca-regras.mjs:183`). Putting the file in `CONFIG` would change what the daily round scans and would require bumping `VERSAO_REGRAS` (`scripts/seguranca-regras.mjs:34`): reading it stays separate.
- Component detection only exists for an installed folder (`apps/gerenciador/src/agente/claude.ts:154`, `packages/core/src/node/controlador/claude.ts:64`). Nothing lists the content of a remote repository.
- `scripts/atualizar.mjs:131-175` runs everything at the top level: the query (`:48-54`) and the contributor count (`:107`) cannot be imported, and `scripts/propor.mjs` needs its own copy.
- Not read or detected: a `SKILL.md` above 300 KB, a skill without `SKILL.md`, a command or agent outside `commands/` and `agents/`, a connector that is only an `npx` package without `.mcp.json`, and a marketplace's remote `source`.
- The repository is private, and the issue of someone without access does not exist: the feature only works after it is opened up (same limitation as `operations/community-showcase.md`).
- To confirm before building: whether the `opened` event already carries the label the form adds. If not, the trigger becomes `labeled`.
- Outside this spec: a button on the site that opens the issue already filled with the URL, as `site/community.md` R10 does with the pack. No owning spec yet; it is the first to write after this one.
- Outside this spec: the same reading on the weekly candidate list (`.github/workflows/descobrir-projetos.yml:38-39`). No owning spec yet; it comes after the button.
- Outside this spec: a folder URL (`/tree/<ref>/<pasta>`) of a monorepo, which needs resolving the `ref` and limiting the reading to the folder; another host (GitLab, Codeberg) and `.zip`; a whole pack by URL. No owning spec yet.
- Outside this spec: the Action opening a pull request with the card. It will not be done: it takes human review out of the path (R14).
