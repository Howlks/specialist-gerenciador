# Install from the web

> Status: planned · Area: site, operations and core

## What it does

It lets the user put skills, plugins and connectors into their AI from the site, without the manager. The site asks for the AI once and shows the path that AI accepts: command, link or `.zip`. The `.zip` files come out pinned to the analyzed commit.
The manager is one of the AIs in the list and stays the complete path (update, disable, roll back, measure context).
The hosted MCP connector has its own spec: `planned/hosted-connector.md`.

Slices 1 and 2 shipped in `site/install-with-ai.md`. Slice 1: the `ia` field, the AI choice, the `gerenciador`, `claude` (`i.c`) and `claude-web` rows, the list rule and the whole text with the seal. Slice 2: the `plugin` field (old R12, now its R7), the offer (old R15, R8), the generated marketplace (old R1, R9), the `claude plugin validate` step (old R3, R10), the marketplace row and its switch `app.marketplaceOpen` (old R17, R11). What follows is what is left.

## Rules

**One path per AI**

R4. The table of `site/install-with-ai.md` R4 gains these rows, before the last one. The site reads the `.zip` index at `/skills/index.json` (R6); without the index, no item has a `.zip`.

| `ia` | Item | Path |
| --- | --- | --- |
| `claude-web` | `chat` in `env` and a `.zip` in the index (R6) | the link of each `.zip` and the upload steps |
| `cursor`, `vscode` | offerable (`site/install-with-ai.md` R8) with the `mcp` field (R14) | `cursor://anysphere.cursor-deeplink/mcp/install?name=<id>&config=<JSON of the mcp field in base64>`; `vscode:mcp/install?<JSON with name equal to the id and the mcp field, URL-encoded>` |

R5. The new paths follow `site/install-with-ai.md` R6: the whole address or file name before the open or download button, with no `…` and no CSS truncation, and the item's `SecuritySeal` next to it. In the Cursor and VS Code link, the `command` and the `args`, or the `url`, also show. The site only shows the path; the user is the one who opens, copies or uploads, and nothing changes on their computer through the site.
R6. The new step "Gerar os .zip de skill" of `.github/workflows/publicar-site.yml`, after `npm run build` and before publishing, runs `scripts/zip-skills.mjs`. For each `skills` folder (R13) of an offerable item with `gh.licenca` in `MIT`, `Apache-2.0`, `BSD-2-Clause`, `BSD-3-Clause` or `CC-BY-4.0` and a license file (`LICENSE*`, `LICENCE*` or `COPYING*`) at the repository root, it fetches the commit (`git fetch --depth 1 origin <seg.commit>`) and writes `apps/web/out/skills/<id>/<last segment of the folder>-<first 12 hex>.zip`, with the folder at the root of the `.zip`, without what `manager/on-the-web.md` R3 removes, and with two extra files inside the folder: `LICENSE-origem` (the root license file) and `AUTORIA-origem.txt` (the repository address, the commit and the license). Each file goes through `scanFile` (`scripts/security-rules.mjs:211`). No `.zip` for a folder that does not download, of an item without a license from the list or without the license file, that has a file above 307,200 bytes (the scan read limit), that adds up to more than 31,457,280 bytes (the limit of `manager/on-the-web.md` R4) or that has a finding above `info`. The step writes `apps/web/out/skills/index.json` (`id`, `skill`, `file`, `bytes`, `license`) and stops the publishing if it cannot.

**New data and core**

R13. New optional field for `skill` or `plugin` items: `skills`, the list of repository folders that have a `SKILL.md`, relative to the root. Validation refuses an empty path, one with `..`, with `\`, starting with `/`, repeated in the item or with the same last segment as another path of the item.
R14. New optional field for `mcp` items: `mcp`, with `{ command, args }` or `{ url }` (`https` only) and no other key, so that an environment variable value never goes into the link. With `command` `npx`, `uvx` or `bunx`, the package in `args` needs an exact version (`name@1.2.3`); `@latest` or no version is refused, as in `planned/security-phase-2.md` R4. The R4 rows and the R13 and R14 rules live in `packages/core/src/web-install.ts`, like the shipped ones.

## Files

- `data/catalog.json`, `packages/core/src/types.ts:59`, `packages/core/src/catalog.ts:67` and `scripts/validate.mjs:205` — fields `skills` and `mcp` and their validation
- `packages/core/src/web-install.ts:93` — `webPath` gains the `.zip` and Cursor and VS Code rows (R4)
- `apps/web/src/features/app/InstallWithAI.tsx:115` — `Paths`, which gains the `.zip` and Cursor and VS Code paths
- `.github/workflows/publicar-site.yml:50` and new: `scripts/zip-skills.mjs` — skill `.zip` and index

## Tests

- `packages/core/test/web-install.test.ts` (changes) — R4, R13 and R14: one sample item per new table row, the validation of the two fields.
- `apps/web/test/install-with-ai.test.tsx` (changes) — R4 and R5: without `/skills/index.json` no `.zip`, the whole link and `SecuritySeal` next to it, the `command` and `args` of the Cursor and VS Code link.
- `tests/test-zip-skills.mjs` (new, found by the `npm test` pattern) — R6 on a local git repository with a commit after the analyzed one: the `.zip` comes from the analyzed one, name with 12 hex, folder at the root, exclusions, `LICENSE-origem` and `AUTORIA-origem.txt`, an item without a license from the list or without a license file has no `.zip`, an item with two folders, a file above the limit, an `atencao` finding and `index.json`.

## Known failures

- `operations/data-pipeline.md` R6 (the `.zip` carries third-party files, from a repository with a license from the list) changes with R6.
- `seg.commit` has the full commit only once a commit is released (`operations/catalog-security.md` R13, R20): nothing is offerable before the first released commit, so few items have a `.zip` or a link at first. Claude Code 2.1.29 has neither `sha` nor `git-subdir` (suspected: there the `sha` is discarded with no error and the plugin comes from the default branch).
- The plugin name, the source marketplace and the skill folders only exist in the text of `i.c`, so slice 2 filled `plugin` only where the repository confirmed it. Left out: `antislop` installs `antislopui@antislopui` (`data/catalog.json:645`), `ida-mcp` comes from another repository (`data/catalog.json:6489`), `phaser` uses `--skill '*'` in the engine repository (`data/catalog.json:6235`), `anthropic-skills` installs two plugins (`data/catalog.json:265`), `claude-mem` (`data/catalog.json:2460`) has no released commit, and `unreal` (see `site/install-with-ai.md`). `core/catalog-format.md` R4 changes with R13 and R14.
- Connector only as text: `comfyui-mcp` runs `npx -y comfyui-mcp@latest` (`data/catalog.json:597`), and `context7` (`data/catalog.json:2569`), `unity-mcp`, `godot-ai` and `x64dbg-mcp` are `info`. Without the `mcp` field (R14), there is no Cursor or VS Code link.
- On the site, the export checks a closed list, without `skills/` (`apps/web/scripts/post-build.mjs:32`): `site/routes-and-static-export.md` R3 and R9 change.
- `scanFile` only reads instructions, code and configuration (`scripts/security-rules.mjs:152-154`, `:180`): images, binaries, `.tsx`, `.html`, code in `tests/` or `examples/` and the other `.md` files outside `skills/`, `agents/`, `commands/` and `.claude/` would go into the R6 `.zip` unread, with the "analisado" ("analyzed") seal.
- To confirm before building: in which Claude accounts skill upload as `.zip` shows up; whether Cursor and VS Code accept the link with only `command` and `args`, or `url`.
- Outside this spec: the hosted MCP connector, the counter and the hosting, in `planned/hosted-connector.md`.
- Outside this spec: a marketplace per theme (`https://<site>/marketplaces/<theme>.json`), postponed: the same plugin in two marketplaces becomes two ids, and a marketplace added by URL does not accept a relative source. No owner spec yet.
- Outside this spec: Codex, Gemini CLI, OpenCode, Windsurf and ChatGPT as `ia` values, after confirming each one's command, in `planned/manage-cursor-and-codex.md` (Codex) and `core/more-ais-and-manifest.md` (the others); and the path Customize > Plugins > Add marketplace in the Claude chat and desktop, which an account without that menu does not have.
- Outside this spec: the vocabulary of AI names (`claude` is Claude Code, `claude-web`, `cursor`, `codex`, `vscode`, `gemini-cli`, `opencode`, `windsurf`) is documented in `core/controller-adapters.md`; this spec uses only `gerenciador`, `claude`, `claude-web`, `cursor` and `vscode`.
