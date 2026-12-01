# Media: preview and creator videos

> Status: partial · Area: core

## What it does

Rules shared by the site and the manager for showing the preview (before and after) and the creator videos of an item or pack. Nothing is downloaded or hosted: only the official player, after the click.

## Rules

R1. Only two video formats are valid: `https://www.youtube.com/watch?v=<11 caracteres>` and `https://www.instagram.com/(p|reel)/<5 a 40 caracteres>/`.
R2. The YouTube player is `https://www.youtube-nocookie.com/embed/<id>`. The Instagram one is `https://www.instagram.com/<p|reel>/<id>/embed`.
R3. `ORIGENS_PLAYER` has only `https://www.youtube-nocookie.com` and `https://www.instagram.com`. The manager's `frame-src` is only this list. The site's adds `https://accounts.google.com` and `https://giscus.app`.
R4. `videosParaMostrar` drops links outside the format and puts first the videos in the page's language, then the ones without a language, then the ones in the other language.
R5. `videosDoPack`: if the pack's `videos` list is not empty, it uses only that list, already filtered and sorted (R4), even if no link is left. If it is empty or missing, it takes from each item the first video after R4; if that one is already in, the item gets no video.
R6. A pack shows at most 4 videos.
R7. Each video in the catalog has `url`, `titulo` and `criador` (up to 200 letters), `canal`, `verificado` (AAAA-MM-DD) and an optional `idioma` (`pt` or `en`). From 1 to 6 per item or pack. An unknown field, a repeated video and the old `video` field on the item are errors.
R8. The preview has `antes`, `depois`, `tarefa`, `tarefaEn`, an optional `clipe` and `credito`. Any other field is an error.
R9. Rules R7, R8 and R13 to R16 are checked at build time (`scripts/validar.mjs`), not in `packages/core/src/midia.ts`.
R10. The video card shows title, creator and platform, without fetching a thumbnail. The iframe is only created after the click, without `autoplay` and with `referrerPolicy` `strict-origin-when-cross-origin`. The links to the original video and to the channel are always visible.
R11. The preview clip plays muted, in a loop, with controls, without `autoplay` and with `preload="none"`.
R12. In the manager, the preview images and clip come from the site (`ORIGEM_SITE`, `https://specialistagent.com.br`), the only outside origin in `media-src` and the only extra one in `img-src` besides `*.googleusercontent.com`. It sends `Referrer-Policy: strict-origin-when-cross-origin` and `X-Frame-Options: DENY`.
R13. The `canal` matches the platform: on YouTube, `@nome`, `channel/UC…`, `c/` or `user/`; on Instagram, the profile `https://www.instagram.com/<nome>/`.
R14. `antes` and `depois` are webp, avif, png, jpg or jpeg in `/previas/<id>/`, up to 400 KB, and cannot be the same file. The clip is mp4 or webm, up to 3 MB, from 1 to 20 s. Each file must exist in `apps/web/public`.
R15. Each image and the clip have `alt` and `altEn` of 10 to 300 letters. `tarefa` and `tarefaEn` have 20 to 500 letters.
R16. `credito.autor` is required, up to 120 letters. `credito.licenca` is one of `proprio`, `CC0-1.0`, `CC-BY-4.0`, `CC-BY-SA-4.0`, `MIT`, `Apache-2.0`, `BSD-2-Clause` and `BSD-3-Clause`. Outside `proprio`, `credito.fonte` is an `https://` link.

## Files

- `packages/core/src/midia.ts:35`, `:43`, `:49` — `ORIGENS_PLAYER`, `plataformaDoVideo`, `playerDoVideo`
- `packages/core/src/midia.ts:59`, `:66` — `videosParaMostrar`, `videosDoPack`
- `scripts/validar.mjs:66` — `validarPrevia`
- `scripts/validar.mjs:108` — `validarVideos`
- `apps/web/src/lib/csp.ts:8` — the site's `frame-src`
- `apps/web/src/features/midia/CartaoVideo.tsx:13` — video card and list on the site
- `apps/gerenciador/src/interface/src/features/midia/Midia.tsx:13` — preview and card in the manager
- `apps/gerenciador/src/agente/servidor.ts:43` — `ORIGEM_SITE` and the content policy

## Tests

- `apps/web/test/midia.test.tsx` — validation of the preview and the videos, player, order by language, `videosDoPack` (only the happy path), the site's card, muted clip without `autoplay`, the site's `frame-src`.
- `apps/gerenciador/tests/agente/midia.test.ts` — the manager's content policy and headers.
- No test in `packages/core`. No test of the manager's card and preview, or of `preload="none"`.

## Known failures

- No item or pack has `previa` today, and the folder `apps/web/public/previas/` does not exist: only the empty state shows.
- `docs/PREVIEW.md:88` says "the first video of each item"; the code cuts at 4 and takes the first one after the order by language (`packages/core/src/midia.ts:70-73`).
- The URL regexes are copied in `packages/core/src/midia.ts:37-38` and `scripts/validar.mjs:103-104`, without a single source: if one changes alone, the build accepts a link that the screen drops.
- suspected: the manager builds the preview address with `siteUrl(catalog)` (`apps/gerenciador/src/interface/src/lib/catalog.ts:57`), which uses `catalog.site` if it exists; any other origin there would be blocked by the CSP, which only allows `ORIGEM_SITE` (`apps/gerenciador/src/agente/servidor.ts:43-44`).
