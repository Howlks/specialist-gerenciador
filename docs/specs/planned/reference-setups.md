# Reference setups

> Status: planned · Area: core, manager and site

## What it does

Shows how well-known people and teams set up their AI for web, video, data and other uses. Each setup is a catalog pack, built by curation from a public source: it carries the author, the link, the date the source was checked and a summary written by curation. It installs like any pack, with the usual plan and confirmation. Nothing is copied from the source, and nothing is collected from the reader. This is the owning spec of what `planned/guides-and-tips.md` left out.

## Rules

**Format**
R1. A pack gets three optional fields: `fonte` (`autor`, `url`, optional `titulo`, `verificado`; any other key is an error), `resumo` (with `en.resumo`) and `fora` (list of names). A pack with `fonte` is a "setup de referência" (reference setup). Changes `core/catalog-format.md` R9.
R2. The build checks `fonte`: `autor` of 1 to 120 letters and `titulo` of up to 200, with no control character; `url` with `https://`, up to 300 characters, no space, no user or password and with a host that has a dot and is not an IP number or `localhost`; `verificado` is a real date `AAAA-MM-DD`, not after the build day. Changes `operations/catalog-validation.md` R13.
R3. A pack with `fonte` has a `resumo` of 40 to 600 letters, an `en.resumo` likewise, 2 to 15 `mods` and `tema: "referencia"`; without `fonte`, `resumo`, `fora` and the `referencia` theme are errors. `fonte` together with `house` is an error. `fora` has 1 to 8 names of 2 to 60 letters, with no control characters: what the source uses and the catalog does not have. The `referencia` theme exists in `temas` and in `en.temas`, at the end of the list.
R4. The build uses the clock of `generateData` (`agora`); `validateCatalog` accepts `hoje` and, without it, uses today's date. A source checked more than 180 days ago is "stale": the build does not fail and `node scripts/validate.mjs` lists the ids and dates after "Catálogo ok", exiting with 0.
R5. The core rejects a catalog whose pack has a `fonte` that is not an object or with `fonte.url` outside `https:` (`core/catalog-format.md` R14 and R15). A downloaded or private catalog cannot bring a link with another scheme to the screen.

**Read in the core**
R6. `referenciaDoPack(pack, lang, hoje)` (`packages/core/src/referencia.ts`, new, no `node:*`) returns `{ autor, url, titulo, verificado, resumo, fora, velha }` or `null` when the pack has no `fonte` with `autor`, an `https:` `url` and `verificado` in the format. `resumo` comes from `en.resumo` with `lang` `en` and falls back to Portuguese if missing. Every text comes out with control characters replaced by a space. `velha` is true after 180 days. It uses no network.
R7. Pack search gets `autor` with name weight (3) and `resumo` and `en.resumo` with text weight (1) (`core/filters-and-search.md`; `site/packs.md` R17). A pack without `fonte` searches as today.

**Show**
R8. With no pack with `fonte`, nothing new shows: no chip, no group and no text (a theme only has a chip when it has a pack, `apps/web/src/lib/catalogo/index.ts:41`). With them, the `referencia` theme is a regular theme of `site/packs.md` R1 and R7 and of `manager/packs-screen.md` R2. There is no new filter.
R9. The pack card, on the site and in the manager, shows for a reference setup: the tag "Setup de referência" (pt and en); the `resumo`; "Fonte: <autor>, <titulo ou host>" as a link; "Conferido em <data>"; "Fora do catálogo: <fora>" when present; and the fixed text "Montado pela curadoria a partir de uma fonte pública. Não é um pack do autor nem foi aprovado por ele." With `velha`, it adds "Conferido há mais de 6 meses: o setup pode ter mudado." Changes `site/packs.md` R8 and R21 and `manager/packs-screen.md` R3.
R10. The source link opens in another tab with `rel="noopener noreferrer"`, only after the click. Nothing from the source is fetched or preloaded: no image, favicon, iframe or network request, and no request to the local agent. A video by the author goes in `videos` (only YouTube or Instagram, `core/media.md` R1, R7 and R13); the `fonte` never becomes a player.
R11. The new texts exist in Portuguese and English on the site and in the manager. They do not contain "seguro", "safe", "secure", "oficial", "official" or "aprovado pelo autor" (`AGENTS.md`).

**Install**
R12. Installing a reference setup is installing the pack: `combo:<id>`, `pack:<id>`, the plan, each item's seal, the advanced-use warning and the confirmation are the usual ones (`core/install-plan.md`, `manager/install-plan-and-advanced-use.md`). `fonte`, `resumo` and `fora` never go into a command, plan or setup code: the `SA-` code carries only ids. An item at `risco` leaves the pack as in `core/catalog-format.md` R19.

**Terminal and connector**
R13. `combos` marks the reference setup with "referência" and the author in the list. `combos --referencia` lists only those; the flag only works in `combos` (`packages/cli/src/args.ts:70`). `combos <id>` prints after the goal: summary, source (author, title, link), "Conferido em", "Fora do catálogo" and the fixed text of R9, with the stale-source warning in yellow. With no catalog with a setup, `--referencia` says "Nenhum setup de referência." and exits with 0. Changes `core/cli-commands.md`.
R14. `list_packs` (MCP) returns `reference` on each pack: `null` or `{ author, url, title, checkedAt, summary, outsideCatalog, stale }` in the client's language, from `referenciaDoPack`, and accepts `theme: "referencia"`. The tool description cites the theme. `install_plan` and `open_in_app` do not change. Changes the table in `core/mcp-connector.md`.

## Files

- `packages/core/src/referencia.ts` (new) — `TEMA_REFERENCIA`, `DIAS_FONTE_VELHA`, `referenciaDoPack` (R6)
- `packages/core/src/catalog.ts:89-97` — `fonte` in `validateCatalog` (R5); `packages/core/src/filters.ts:365-387` — pack search (R7)
- `packages/core/src/types.ts:95`, `apps/web/src/lib/catalogo/tipos.ts:135`, `apps/gerenciador/src/shared/catalog.ts:64` — new `Pack` fields
- `scripts/validate.mjs:185-195` — pack with `fonte` (R1 to R3), `hoje` and the list of stale sources (R4); `scripts/data.mjs:38` — passes `agora`
- `data/catalogo.json` — `temas.referencia` and `en.temas.referencia` (R3)
- `apps/web/src/features/packs/CartaoPack.tsx:61-69` — tag and source block (R9, R10); `apps/web/src/lib/i18n/textos/packs.ts` — texts
- `apps/gerenciador/src/interface/src/features/packs/PacksScreen.tsx:24-64` — the same on the card; `apps/gerenciador/src/interface/src/i18n/pt/base.ts` and `en/base.ts` — texts
- `packages/cli/src/commands/combos.ts:11`, `:27` and `packages/cli/src/args.ts:70` — list, detail and `--referencia` (R13)
- `packages/cli/src/mcp/tools.ts:86-90`, `:208` — `reference` and the description (R14)
- `docs/CURATION.md:71` — "Reference setup" section: public source with no sign-in, summary in curation's own words, no copied text or file, check again every 180 days, takedown request handled the same day, no name of a person without a public source

## Tests

- **Format:** `apps/web/test/dados.test.ts` — `fonte` with an `http://` `url`, with a user, with an IP, with no dot, with an extra key, fake date, future date (with a fixed `hoje`), short `resumo`, no `en.resumo`, pack with `house`, `fora` with 9 names, `resumo` without `fonte`, `referencia` theme without `fonte`: each gives an error; a correct pack passes; a 181-day-old source goes into the stale list and does not break the build (R1 to R4). `packages/core/test/core.test.ts` — `fonte.url` `javascript:` or `http:` rejects the catalog (R5).
- **Core:** `packages/core/test/referencia.test.ts` (new) — pack without `fonte` gives `null`; language and fallback to Portuguese; control (`\u001b[31m`) becomes a space; `velha` on day 180 and on day 181; `isomorphic.test.ts` keeps passing (R6). `packages/core/test/filters.test.ts` — find the pack by author and by summary; a regular pack unchanged (R7).
- **Screens:** `apps/web/test/componentes.test.tsx` — card with all blocks, the link's `target` and `rel`, no `<img>`, `<iframe>` or `fetch`, stale-source warning, regular pack with nothing new; with no setup in the catalog there is no chip or group (R8 to R10). `apps/gerenciador/tests/interface/referencia.test.tsx` (new) — the same on the card, and no click calls the agent (R8 to R10). `apps/web/test/textos.test.ts` and `apps/gerenciador/tests/agente/textos.test.ts` — keys in both languages and without the words of R11.
- **Install:** `packages/cli/test/cli.test.ts` — the plan of the setup's `combo:<id>` is that of the `mods`; a `resumo` with `; rm -rf` is only printed; the `SA-` does not carry `fonte` (R12).
- **Terminal and connector:** `packages/cli/test/cli.test.ts` — `combos`, `combos --referencia`, `combos <id>` with a fake catalog, `--referencia` on another command is a usage error, text without control characters. Test of `list_packs` with `reference` and `theme: "referencia"` (R13, R14).

## Known failures

- No pack has `fonte`, `resumo` or `fora` today (`data/catalogo.json:7558`): the feature starts invisible (R8). The first batch is curation work, with each source checked and dated; this spec lists no people.
- `validateCatalog` does not receive the date (`scripts/validate.mjs:149`) and `generateData` does not pass `agora` to it (`scripts/data.mjs:38`): without R4, the date check would depend on the machine's clock.
- The chosen theme does not go into the URL (`site/packs.md`, "Known failures"): the link to the setup list does not open the theme. `?pack=<id>` opens a setup (`site/packs.md` R15).
- The `list_packs` description hardcodes the 7 current themes (`packages/cli/src/mcp/tools.ts:88`).
- No color of its own for `referencia` in `COR_TEMA` (`apps/web/src/lib/catalogo/index.ts:28-36`): it uses the default gray of `corTema`.
- The catalog cannot prove that the `resumo` does not copy the source: only curation checks it, following the guide in `docs/CURATION.md`.
- Outside this spec: checking whether the source link still responds (needs network in the build or in the stats Action); no owning spec yet.
- Outside this spec: applying a reference setup as a controller profile (enable what matches and stash the rest, `core/controller-profiles.md`); no owning spec yet.
- Outside this spec: a reference setup submitted by the community. The showcase only receives catalog ids (`operations/community-showcase.md` R3) and its pack has no `fonte`.
- Outside this spec: the AI citing the setup in the conversation through `recomendar` (`planned/advisor.md`).
