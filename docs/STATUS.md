# Status

The registry of work: what is in progress, what comes next, what is parked and what went live. Every session starts here (`AGENTS.md`); how a slice runs is in [FLOWS.md](FLOWS.md). Every version is in [Releases](https://github.com/Howlks/specialist-gerenciador/releases).

## Now

The slices in progress are the open pull requests that are not Dependabot's: [open pull requests](https://github.com/Howlks/specialist-gerenciador/pulls). Each description holds the slice brief and the handoff. There are three at most, in files that do not overlap.

## Queue

Top first, ten at most. A feature is cut into slices when it reaches the top. The order of the features behind these is the build order in [specs/README.md](specs/README.md). The pull request that delivers a slice deletes its line here and adds one under "Delivered". The R numbers are rules of [method gates](specs/operations/method-gates.md).

1. Weekly newsletter, the first edition: the week 51 draft published on 2026-12-18 (`specs/operations/weekly-newsletter.md`).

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

- 2026-12-12 · UGC ad pack "Anúncio em vídeo estilo UGC, feito com IA": the in-house skill `ugc-video-ad` writes a 15 to 45 second 9:16 script from the user's facts, voices it with a local Kokoro and renders it with Remotion from the user's own pictures, always with a "Feito com IA" / "Made with AI" label on screen from start to end and again at the end card, refusing to render without it; faceless by default, no fake testimonials, plus Kokoro and Remotion (`specs/operations/ugc-ad-pack.md`) · #325
- 2026-12-12 · Video cuts pack "Cortes de vídeo no seu PC": the in-house skill `video-cuts` checks ffmpeg and a local Whisper, transcribes on the PC, suggests cuts with the hook copied from the transcript and runs ffmpeg only on approved cuts, with `-n` into new files; plus Whisper and Auto-Editor, and the skill inherits Whisper's PC verdict through `req.from` (`specs/operations/house-skills.md` R10 to R16) · #324 · 3.41.0
- 2026-12-12 · `/llms.txt` on the site: the brand, the slogan, a paragraph of facts and links to the main pages, the catalog, the feed, the repository, the npm package and every official pack, found missing by the first GEO audit (`specs/site/seo.md` R19) · #323 · 3.40.0
- 2026-12-12 · GEO pack "GEO: sua marca nas respostas das IAs": the in-house skill `brand-in-ai-answers`, hosted in `skills/`, asks the running agent 10 buyer questions without and with web search and writes a dated report with a fixed no-promise disclaimer, plus geo-seo-claude; the first report audits Specialist Agent itself (`specs/operations/house-skills.md`) · #322 · 3.39.0
- 2026-12-12 · Reference setups: packs built by curation from a public source, with the author, the link, the day checked and a summary, on the site's pack card and page and in the manager's Packs screen; first three: Affaan Mustafa, Remotion and Addy Osmani (`specs/core/reference-setups.md`) · #321 · 3.38.0
- 2026-12-12 · Community tips: a short tip about an item, sent as an issue with `tip` and approved by curation, shows in the item's Details tab on the site and in the manager, which downloads `/tips.json` once a day (`specs/operations/community-tips.md`) · #319 · 3.37.0
- 2026-12-12 · Compare 2 or 3 items side by side: "Comparar" on the Explore cards, a bar with the marked items and `/compare` with what each does, kind, seal, weight, size, where it runs, GitHub, the PC verdict and "Adicionar" (`specs/site/compare-items.md`) · #318 · 3.36.0
- 2026-12-12 · Security, phase 2: curation can block an item (`bloqueado`); it stays in the catalog, its plan has no step and the site, the manager, the agent and the connector refuse to install it (`specs/planned/security-phase-2.md` R13) · #316 · 3.35.0
- 2026-12-12 · "Em alta na semana" on Explore with a way to support the project, and the Amazon Associates line when the tag is on (`specs/site/trending-week.md`) · #317 · 3.34.0
- 2026-12-12 · Creator courses: a creator of the catalog videos shows a course on their page, with the sales link (marked when it is an affiliate link), and asks for it with a form (`specs/site/creator-courses.md`) · #315 · 3.33.0
