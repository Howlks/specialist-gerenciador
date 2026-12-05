# Community hub

> Status: ready · Area: site

## What it does
One place for the community, at `/community` ("Comunidade" / "Community"): the showcase of community packs, how to use a pack someone shared, the GitHub Discussions, the Discord server and the people who contributed.
The showcase, the shared packs block and the link to the profiles by task are always there. The other sections show only when their data or config is filled, so an empty config leaves no dead block: the Discord section stays hidden until the server exists and its invite is in `data/config.json` (`comunidade.discord`).
The page leaves room, in this order after the contributors, for tips ([../planned/community-tips.md](../planned/community-tips.md)), supporters ([support.md](support.md)) and numbers ([../planned/numbers-dashboard.md](../planned/numbers-dashboard.md)). The newsletter ([../planned/weekly-newsletter.md](../planned/weekly-newsletter.md)) links from this page when it exists, and the profile showcase ([../planned/profile-showcase.md](../planned/profile-showcase.md)) already does (R13); neither gets a header entry.

## Rules
R1. The route is `/community`, in the `(site)` group ([routes-and-static-export.md](routes-and-static-export.md) R1). The generated HTML has the title "Comunidade" with its own canonical, alternates and Open Graph ([seo.md](seo.md) R3); in the browser the tab title follows the language: "Comunidade · <marca>" or "Community · <marca>". The route is in `SITE_ROUTES`, so the sitemap lists it with its alternates ([seo.md](seo.md) R8). Maintenance mode replaces it like the other pages of the group ([maintenance-mode.md](maintenance-mode.md) R4).
R2. The header lists it as a section, "Comunidade" ("Community"), between "Packs" and "Meu setup", in the row and in the menu ([site-header.md](site-header.md) R3, R6). Nothing else about the community gets a header entry.
R3. The page has, from the top: the title with a short introduction; the showcase; the shared packs; the profiles by task; the discussions; Discord; the contributors.
R4. Showcase: the community showcase of [community.md](community.md) with every approved pack. It is always there: with no pack, its empty state and the "Enviar meu pack" ("Submit my pack") button (community.md R8 to R11).
R5. Shared packs: always there. It says that a pack link or code (`SA-...`) received from someone opens on the shared pack page, which shows what comes in it before anything goes into the setup, with the "Colar um código" ("Paste a code") link to `/pack` (the code field, [shared-pack.md](shared-pack.md)), and that one's own setup is shared from My setup, with the "Compartilhar meu setup" ("Share my setup") link to `/setup`.
R6. Discussions: only when `comunidade.giscus.repo` is filled (the repository whose GitHub Discussions keep the comments, [item-drawer.md](item-drawer.md)). It has the "Abrir as discussões" ("Open the discussions") link to `https://github.com/<repo>/discussions` and one link per category, to `https://github.com/<repo>/discussions/categories/<slug>`: "Dúvidas" ("Questions", `duvidas`), "Ideias" ("Ideas", `ideias`), "Mostre seu setup" ("Show your setup", `mostre-seu-setup`), "Novidades" ("News", `novidades`) and "Comentários dos itens" ("Item comments", `pacotes`).
R7. Discord: `comunidade.discord` in `data/config.json`. After trimming, only `https://discord.gg/<code>` or `https://discord.com/invite/<code>` is accepted, with a code of 2 to 64 letters, digits or hyphens and nothing after it. Any other value (`http://`, another host, a path, a query, a space) counts as empty, and empty hides the section. The section has only the "Entrar no Discord" ("Join the Discord") outside link: no widget, embed or script from Discord, so the content policy does not change and the privacy policy needs no new section ([legal-pages.md](legal-pages.md) R5).
R8. Contributors: `contributors` in `catalog/repo.json`, written by the data step ([../operations/data-pipeline.md](../operations/data-pipeline.md) R23). First the code authors, from `GET https://api.github.com/repos/<repo>/contributors?per_page=100` without a token, in the API order, without the accounts of type `Bot` and the logins ending in `[bot]`; then the authors of the community packs (`data/comunidade.json`) that the showcase shows (a title, a `https://github.com/` address and at least one item still in the catalog, as [community.md](community.md)) who are not in the list yet. A person in both gets both marks. No internet, an HTTP error, a body that is not a list or any other error of the API gives `null`; a `data/comunidade.json` with invalid JSON stops the data step, like the other inputs ([../operations/data-pipeline.md](../operations/data-pipeline.md) R23).
R9. The browser checks the list again: a login in the GitHub form (letters, digits and hyphens, up to 39, not starting with a hyphen) and not ending in `[bot]`; an avatar only from `https://avatars.githubusercontent.com/` (otherwise no picture); the marks only `code` and `pack`, at least one; no login twice (case ignored); at most 100. `null`, a value that is not a list or an empty list after the check hides the section.
R10. Each contributor is a link to `https://github.com/<login>` in a new tab, with `rel="noopener noreferrer"`: the avatar with `s=64` (the same rule as community.md R18), `referrerPolicy="no-referrer"`, `loading="lazy"` and an empty `alt`; the login; and the marks "código" ("code") and "pack".
R11. Every outside link of the page opens in a new tab with `rel="noopener noreferrer"`.
R12. Every text of the page is in Portuguese and English.
R13. Profiles by task: always there. "Perfis por tarefa" ("Profiles by task") says what a profile brings (what stays enabled, what stays stashed and the context weight) and has the "Ver os perfis" ("See the profiles") link to `/profiles` ([../planned/profile-showcase.md](../planned/profile-showcase.md) R10).

## Files
- `apps/web/src/app/(site)/community/page.tsx` — the route and its metadata (R1)
- `apps/web/src/features/community/CommunityHub.tsx:42` — `CommunityHub`, the sections and their conditions (R3 to R11, R13)
- `apps/web/src/features/community/CommunityHub.module.css` — the look
- `apps/web/src/features/community/hub.ts:4` — `DISCUSSION_CATEGORIES`; `:12` — `discussionsUrl`; `:22` — `readContributors` (R6, R9)
- `apps/web/src/features/community/data.ts:14` — `avatarSrc`, the avatar size (R10)
- `apps/web/src/lib/config.ts:130` — `discordInvite` (R7)
- `apps/web/src/features/layout/Header.tsx:25` — `ROUTES` (R2)
- `apps/web/src/features/layout/PageTitle.tsx:11` — the tab title (R1)
- `apps/web/src/lib/seo.ts:9` — `SITE_ROUTES` (R1)
- `scripts/data.mjs:63` — `mergeContributors`; `:96` — `contributorList` (R8)
- `apps/web/src/lib/i18n/texts/community.ts` — the texts (R12)

## Tests
- `apps/web/test/community-hub.test.tsx` — the page with an empty config: showcase with the button, shared packs, no discussions, Discord or contributors and the profiles link (R3 to R5, R13); the discussions and their categories (R6); Discord with valid, invalid and empty invites (R7); the contributors with their links, avatars and marks, and the list check (R9, R10); the outside links (R11); the page in English (R12); the metadata, the tab title and the sitemap (R1); the header link (R2)
- `apps/web/test/data.test.ts` — `mergeContributors` and `contributorList`: bots dropped, pack authors added, both marks, `null` on any error, no token (R8)
- `apps/web/test/routes.test.ts` — `/community` among the pages of the `(site)` group and in the sitemap (R1)
- No test of the look. The header row with the new section was checked by measuring the text with the site's fonts ([site-header.md](site-header.md) Tests).

## Known failures
- The header row from 1280 px has room for the new section because the row leaves out "Início" and shows "Apoiar" as the heart only; this was measured from the fonts, not yet seen in a browser ([site-header.md](site-header.md) R4 and Known failures).
- The discussion categories are a fixed list in the code (R6). A category renamed or removed on GitHub breaks its link until the list changes.
