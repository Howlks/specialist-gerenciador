# Status

The registry of work: what is in progress, what comes next, what is parked and what went live. Every session starts here (`AGENTS.md`); how a slice runs is in [FLOWS.md](FLOWS.md). Every version is in [Releases](https://github.com/Howlks/specialist-gerenciador/releases).

## Now

The slices in progress are the open pull requests that are not Dependabot's: [open pull requests](https://github.com/Howlks/specialist-gerenciador/pulls). Each description holds the slice brief and the handoff. There are three at most, in files that do not overlap.

## Queue

Top first, ten at most. A feature is cut into slices when it reaches the top. The order of the features behind these is the build order in [specs/README.md](specs/README.md). The pull request that delivers a slice deletes its line here and adds one under "Delivered". The R numbers are rules of [method gates](specs/operations/method-gates.md).

1. Weekly newsletter, the first edition: the week 51 draft published on 2026-12-18 (`specs/operations/weekly-newsletter.md`).
2. Security, phase 2, what is left: `bloqueado` in curation, in the plan and on the install button (R13) (`specs/planned/security-phase-2.md`).
3. "Em alta na semana" more visible, with the affiliate notice and the support page (`specs/site/support.md`).
4. Compare 2 or 3 items side by side: what each does, seal, weight and systems.
5. Community tips: short tips on an item, sent as an issue, approved by curation (`specs/planned/community-tips.md`).
6. Reference setups (`specs/planned/reference-setups.md`).

## Parked

Not in the queue until the line says what unblocks it.

- Guides "how it works and what changes on your computer" (`specs/planned/guides-and-tips.md`): started on a local branch, not pushed. Unblocks when it reaches the top of the build order.
- Advisor, library side (`specialist-context`): started locally, not pushed. Same.
- The cover drawing script in the repository (`specs/site/pack-cover.md`); the 15 test imports by path (R3, R7); `/numbers.json` (`specs/operations/numbers-dashboard.md` R9). Unblock when the queue has room.
- Discord notifications (`specs/planned/discord-notifications.md`): waits for the webhook secret.
- Drive share on the site (`specs/site/drive-share.md`): waits for the Picker key.
- English names, the remaining phases (`specs/planned/english-names.md`): wait for owner decisions.

## Delivered

Newest first, ten at most; older ones are in Releases. `date · slice · pull request · version, when one was released`.

- 2026-12-12 · Creator courses: a creator of the catalog videos shows a course on their page, with the sales link (marked when it is an affiliate link), and asks for it with a form (`specs/site/creator-courses.md`) · #PRNUM
- 2026-12-12 · English as the default language: the site's HTML comes out in English; a Portuguese browser or a Brazil time zone switches to Portuguese (`specs/site/language.md`) · #314 · 3.32.0
- 2026-12-12 · Pack cover in the manager's Packs screen, the same as the site's (`specs/manager/packs-screen.md` R18) · #313 · 3.31.0
- 2026-12-12 · Report a pack or an item: "Reportar problema" at the end of item and pack pages opens a ready issue (`specs/site/report-problem.md`) · #312 · 3.30.0
- 2026-12-12 · Public creator profile: `/creators/<name>` for each creator of the catalog videos, with the videos, the projects and the packs (`specs/site/creator-page.md`) · #311 · 3.29.0
- 2026-12-12 · Submit a project by its URL: a robot reads the suggested repository without running it and comments a draft card (`specs/operations/submit-by-url.md`) · #310
- 2026-12-12 · Discover, phase 2: profiles as a mode of the pack, the "Modo" tab (`specs/site/pack-page.md` R13) · #309 · 3.28.0
- 2026-12-12 · Discover, phase 2: a share image for each item page, drawn at build time (`specs/site/share.md` R6) · #307 · 3.27.0
- 2026-12-12 · Community with real content: the creators of the catalog videos on `/community`; no empty showcase anywhere (`specs/site/community-hub.md` R15) · #306 · 3.26.0
- 2026-12-12 · Discover, phase 2: "Compartilhar" on item and pack pages, six networks and copy link (`specs/site/share.md`) · #305 · 3.25.0
