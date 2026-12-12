# Reference setups

> Status: ready · Area: core, manager and site

## What it does

Shows how well-known people and teams set up their AI for web, video, data and other uses. Each setup is a catalog pack, built by curation from a public source: it carries the author, the link, the day the source was checked and a summary written by curation. It installs like any pack, with the usual plan and confirmation. Nothing is copied from the source, and nothing is collected from the reader. This is the owning spec of what `planned/guides-and-tips.md` left out.

## Rules

**Format**
R1. A pack gets three optional fields: `source` (`author`, `url`, optional `title`, `checked`; any other key is an error), `summary` (with `en.summary`) and `missing` (list of names). A pack with `source` is a reference setup ("Setup de referência"). The keys are in English, like the catalog's own (`packs`, `mods`, `theme`, `themes`, `en`; `planned/english-names.md` R18). Changes `core/catalog-format.md` R9.
R2. The build checks `source`: `author` of 1 to 120 characters and `title` of up to 200, with no control character; `url` with `https://`, up to 300 characters, no space, no user or password, and a host with a dot that is not an IP number nor `localhost` (`sourceHost`); `checked` is a real date `AAAA-MM-DD`, not after the build day. Changes `operations/catalog-validation.md` R13.
R3. A pack with `source` has a `summary` of 40 to 600 characters, an `en.summary` likewise, 2 to 15 `mods` and `theme: "reference"`; without `source`, `summary`, `missing` and the `reference` theme are errors. `source` together with `house` is an error. `missing` has 1 to 8 names of 2 to 60 characters, with no control character: what the source uses and the catalog does not have. `summary` and `en.summary` never use the words of R11. The `reference` theme exists in `themes` and in `en.themes`, at the end of both lists.
R4. The build uses the clock of `generateData` (`agora`, passed as `hoje`); `validateCatalog` of the build accepts `hoje` and, without it, uses today. A source checked more than 180 days ago is stale: the build does not fail and `node scripts/validate.mjs` lists the ids and dates after "Catálogo ok", exiting with 0.
R5. The core rejects a catalog whose pack has a `source` that is not an object or whose `source.url` is not `https:` (`validateCatalog`). A downloaded or private catalog cannot bring a link with another scheme to the screen.

**Read in the core**
R6. `referenceOfPack(pack, lang, today)` (`packages/core/src/reference-setup.ts`, no `node:*`) returns `{ author, url, title, host, checked, summary, missing, stale }`, or `null` when the pack has no `source` with an `author`, a `url` that `sourceHost` accepts and a real `checked`. `summary` comes from `en.summary` with `lang` `en` and falls back to Portuguese. Every text comes out with control characters replaced by a space. `stale` is true after 180 days (day 180 is fresh, day 181 is stale). It uses no network.
R7. Pack search gets `source.author` with name weight (3) and `summary` and `en.summary` with text weight (1) (`core/filters-and-search.md`; `site/packs.md` R17). A pack without `source` searches as before.

**Show**
R8. With no pack with `source`, nothing new shows: no chip, no group and no text (a theme only has a chip when it has a pack, on the site and in the manager). With them, the `reference` theme ("Setups de referência", Reference setups) is a regular theme of `site/packs.md` R1 and R7 and of `manager/packs-screen.md` R2, the last one. There is no new filter.
R9. The pack card on the site, the pack page header and the manager's pack card show for a reference setup: the theme tag reads "Setup de referência" (Reference setup); the summary; "Fonte: <author>, <title or host>" (Source: ...) as a link; "Conferido em <date>" (Checked on <date>); "Fora do catálogo: <missing>" (Not in the catalog: ...) when present; and the fixed text "Montado pela curadoria a partir de uma fonte pública. Não é um pack do autor nem foi aprovado por ele." ("Put together by curation from a public source. It is not a pack by the author, and the author did not endorse it."). When stale, it adds "Conferido há mais de 6 meses: o setup pode ter mudado." ("Checked more than 6 months ago: the setup may have changed."). Changes `site/packs.md` R8 and R21, `site/pack-page.md` R2 and `manager/packs-screen.md` R3.
R10. The source link is a plain `<a>` with `target="_blank"` and `rel="noopener noreferrer"`: the browser opens it only on the click. Nothing from the source is fetched or preloaded: no image, favicon, frame or network request, and no call to the local agent. The site reads today's date only after the page opens, so the static HTML never carries a stale warning that the browser would change. A video by the author goes in `videos` (only YouTube or Instagram, `core/media.md`); the `source` never becomes a player.
R11. The new texts exist in Portuguese and English on the site and in the manager. No reference setup text, on screen or in the catalog, contains "seguro", "segura", "safe", "secure", "oficial", "official" or "aprovado pelo autor" (`REFERENCE_FORBIDDEN`).

**Install**
R12. Installing a reference setup is installing the pack: `combo:<id>`, `pack:<id>`, the plan, each item's seal, the advanced-use warning and the confirmation are the usual ones (`core/install-plan.md`, `manager/install-plan-and-advanced-use.md`). `source`, `summary` and `missing` never go into a command, plan, setup code or MCP answer: the `SA-` code carries only ids. An item at `risco` leaves the pack as in `core/catalog-format.md` R19.

**Covers and first batch**
R13. Each reference setup has its own cover and the theme has `theme-reference.png` (`site/pack-cover.md` R1), drawn like the others, with no text and with nothing taken from the source.
R14. The first batch, checked on 2026-12-12, each from a page curation read: `affaan-mustafa-setup` (the short guide of the ECC repository), `remotion-video-setup` (the Remotion docs page on coding agents) and `addy-osmani-setup` (the `agent-skills` repository). `docs/CURATION.md` says how to add the next ones.

## Files

- `packages/core/src/reference-setup.ts:91` — `referenceOfPack` (R6); `:71` — `sourceHost` (R2, R6); `:116` — `referenceProblems`; `:151` — `referenceThemeProblems` (R1 to R3); `:104` — `staleSources` (R4); `:12` — `REFERENCE_FORBIDDEN` (R11)
- `packages/core/src/catalog.ts:125` — `source` in `validateCatalog` (R5); `packages/core/src/filters.ts:455` — pack search (R7)
- `packages/core/src/types.ts:133` — `PackSource`; `apps/web/src/lib/catalog/types.ts:179`, `apps/manager/src/shared/catalog.ts:75` — the new `Pack` fields
- `scripts/validate.mjs:318` — the build check (R1 to R3); `:260` — `hoje`; `:336` — the list of stale sources (R4); `scripts/data.mjs:252` — passes `agora`
- `data/catalog.json` — `themes.reference`, `en.themes.reference` and the first batch (R3, R14); `apps/web/public/covers/theme-reference.png` and one cover per setup (R13)
- `apps/web/src/features/packs/ReferenceSource.tsx:20` — the block (R9, R10); `apps/web/src/features/packs/PackCard.tsx:71` — the tag; `:171` — the block on the card; `apps/web/src/features/packs/PackPage.tsx:259` — in the page header; `apps/web/src/lib/i18n/texts/packs.ts:87` — texts
- `apps/manager/src/interface/src/features/packs/PacksScreen.tsx:41` — `ReferenceSource`; `:83` — the tag; `apps/manager/src/interface/src/i18n/pt/base.ts:272` and `apps/manager/src/interface/src/i18n/en/base.ts:273` — texts
- `docs/CURATION.md` — "Reference setup": public source with no sign-in, summary in curation's own words, no copied text or file, check again every 180 days, a takedown request handled the same day, no person's name without a public source

## Tests

- **Core:** `packages/core/test/reference-setup.test.ts` — no `source` gives `null`; language and fallback to Portuguese; title or host; a control character (`\u001b[31m`) becomes a space; stale on day 181 and not on day 180; the stale list; each bad link (`http:`, user, IP, `[::1]`, `localhost`, no dot, space, over 300); every build error of R1 to R3 and a correct pack passing; the theme at the end; `javascript:`, `http:` or a text as `source` rejects the catalog in the core (R5); the search by author and by summary, a regular pack unchanged, and each real setup found by its author (R7).
- **Build:** `apps/web/test/data.test.ts` — the real catalog passes with the setups and the theme at the end; each bad field of a real setup stops the build; the `reference` theme without `source` and a theme out of place are refused; a `checked` after the build clock stops `generateData`, a source 181 days old does not (R1 to R4, R14).
- **Site:** `apps/web/test/reference-setup.test.tsx` — the card with all blocks, the link's `target` and `rel`, the host without a title, no picture, frame, `fetch` or `window.open` from the source even on the click, the stale warning with a later clock, the English texts, a regular pack with nothing new, each real setup on its card and in its page header, the theme as the last chip listing only the setups, and the texts in both languages without the words of R11 (R8 to R11).
- **Manager:** `apps/manager/tests/interface/reference-setup.test.tsx` — the same on the card; no click calls the agent API, `fetch` or `window.open`; the stale warning and the English texts; a regular pack unchanged; the theme chip, and none without a setup; the texts in both languages without the words of R11 (R8 to R11).
- **Install:** no test of its own: the setup is a regular pack, so the plan, `combo:<id>` and the `SA-` code tests of the pack cover it (R12).

## Known failures

- The terminal and the connector do not know reference setups yet: `combos` lists them as plain packs, with no "referência" mark, no `--reference` flag and no source block, and `list_packs` (MCP) returns no `reference` field. Next slice; it changes `core/cli-commands.md` and `core/mcp-connector.md`.
- The chosen theme does not go into the URL of the manager (`site/packs.md` R24 covers only the site). `?pack=<id>` opens a setup on the site (`site/packs.md` R15).
- No color of its own for `reference` in `THEME_COLOR` (`apps/web/src/lib/catalog/index.ts`): it uses the default gray of `themeColor`, which matches its covers.
- The catalog cannot prove that the summary does not copy the source: only curation checks it, following `docs/CURATION.md`.
- The cover drawing script stays outside the repository, as for the other covers (`site/pack-cover.md`).
- Outside this spec: checking whether the source link still responds (needs network in the build or in the stats Action); no owning spec yet.
- Outside this spec: applying a reference setup as a controller profile (enable what matches and stash the rest, `core/controller-profiles.md`); no owning spec yet.
- Outside this spec: a reference setup submitted by the community. The showcase only receives catalog ids (`operations/community-showcase.md` R3) and its pack has no `source`.
- Outside this spec: the AI citing the setup in the conversation through `recomendar` (`planned/advisor.md`).
