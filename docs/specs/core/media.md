# Media: preview and creator videos

> Status: ready · Area: core

## What it does

Rules shared by the site and the manager for showing the preview (before and after) and the creator videos of an item or pack. Nothing is downloaded or hosted: only the official player, after the click. Today no item or pack has a preview yet (`previa`), so only the manager's empty state shows (the site shows nothing in its place); the first ones will be the owner's own screenshots (`credito.licenca: proprio`) of the most installed packs.

## Rules

R1. Only two video formats are valid: `https://www.youtube.com/watch?v=<11 caracteres>` and `https://www.instagram.com/(p|reel)/<5 a 40 caracteres>/`. The rule lives once, in `videoPlatform` (`packages/core/src/media.ts:43`), and the build validation imports it.
R2. The YouTube player is `https://www.youtube-nocookie.com/embed/<id>`. The Instagram one is `https://www.instagram.com/<p|reel>/<id>/embed`.
R3. `PLAYER_ORIGINS` has only `https://www.youtube-nocookie.com` and `https://www.instagram.com`. The manager's `frame-src` is only this list. The site's adds `https://accounts.google.com` and `https://giscus.app`.
R4. `videosToShow` drops links outside the format and puts first the videos in the page's language, then the ones without a language, then the ones in the other language.
R5. `packVideos`: if the pack's `videos` list is not empty, it uses only that list, already filtered and sorted (R4), even if no link is left. If it is empty or missing, it takes from each item the first video after R4; if that one is already in, the item gets no video.
R6. A pack shows at most 4 videos (`MAX_PACK_VIDEOS`, `packages/core/src/media.ts:66`), and the build refuses a pack whose own list has more.
R7. Each video in the catalog has `url`, `titulo` and `criador` (up to 200 letters), `canal`, `verificado` (AAAA-MM-DD) and an optional `idioma` (`pt` or `en`). From 1 to 6 per item and 1 to 4 per pack. An unknown field, a repeated video and the old `video` field on the item are errors.
R8. The preview has `antes`, `depois`, `tarefa`, `tarefaEn`, an optional `clipe` and `credito`. Any other field is an error.
R9. Rules R7, R8 and R13 to R16 are checked at build time (`scripts/validate.mjs`). Of them, only the address formats of the preview files (`PREVIEW_IMAGE` and `PREVIEW_CLIP`, R14) live in `packages/core/src/media.ts`, because the manager checks them too (R12).
R10. The video card shows title, creator and platform. On the site a YouTube card also shows the thumbnail from `THUMBNAIL_ORIGIN` (`https://i.ytimg.com`), built by `videoThumbnail`; Instagram has none. The manager fetches the thumbnail only with the feed switch `app.videoThumbnails` on (`manager/drawer-and-media.md` R27); off, its card has no image. The iframe is only created after the click, without `autoplay` and with `referrerPolicy` `strict-origin-when-cross-origin`. The links to the original video and to the channel are always visible.
R11. The preview clip plays muted, in a loop, with controls, without `autoplay` and with `preload="none"`.
R12. In the manager, the preview images and clip come from the site (`SITE_ORIGIN`, `https://specialistagent.com.br`), the only outside origin in `media-src` and the only extra one in `img-src` besides `*.googleusercontent.com` and, with the switch `app.videoThumbnails` on, `THUMBNAIL_ORIGIN` (`manager/drawer-and-media.md` R27). The window builds their addresses from the same constant, never from the catalog's `site`, and shows a preview only when `antes` and `depois` match `PREVIEW_IMAGE`; a clip outside `PREVIEW_CLIP` is left out. It sends `Referrer-Policy: strict-origin-when-cross-origin` and `X-Frame-Options: DENY`.
R13. The `canal` matches the platform: on YouTube, `@nome`, `channel/UC…`, `c/` or `user/`; on Instagram, the profile `https://www.instagram.com/<nome>/`.
R14. `antes` and `depois` are webp, avif, png, jpg or jpeg in `/previas/<id>/` (the item or pack id), up to 400 KB, and cannot be the same file, by name or by content. The clip is mp4 or webm, up to 3 MB, from 1 to 20 s. Each file must exist in `apps/web/public`.
R15. Each image and the clip have `alt` and `altEn` of 10 to 300 letters. `tarefa` and `tarefaEn` have 20 to 500 letters.
R16. `credito.autor` is required, up to 120 letters. `credito.licenca` is one of `proprio`, `CC0-1.0`, `CC-BY-4.0`, `CC-BY-SA-4.0`, `MIT`, `Apache-2.0`, `BSD-2-Clause` and `BSD-3-Clause`. Outside `proprio`, `credito.fonte` is an `https://` link.

## Files

- `packages/core/src/media.ts:35`, `:43`, `:49` — `PLAYER_ORIGINS`, `videoPlatform`, `videoPlayer`
- `packages/core/src/media.ts:59`, `:69` — `videosToShow`, `packVideos`
- `scripts/validate.mjs:113` — `validatePreview`
- `scripts/validate.mjs:169` — `validateVideos`
- `apps/web/src/lib/csp.ts:9` — the site's `frame-src`
- `apps/web/src/features/media/VideoCard.tsx:14` — video card and list on the site
- `apps/manager/src/interface/src/features/media/Media.tsx:16` — preview and card in the manager
- `packages/core/src/media.ts:80`, `:82` — `PREVIEW_IMAGE`, `PREVIEW_CLIP`
- `packages/core/src/media.ts:85`, `:91` — `THUMBNAIL_ORIGIN`, `videoThumbnail`
- `apps/manager/src/shared/site.ts:4` — `SITE_ORIGIN`, for the content policy (`apps/manager/src/agent/server.ts:49` — `contentPolicy`) and the preview

## Tests

- `apps/web/test/media.test.tsx` — validation of the preview and the videos, player, order by language, `packVideos` (only the happy path), the site's card, muted clip without `autoplay`, the site's `frame-src`.
- `apps/manager/tests/agent/media.test.ts` — the manager's content policy and headers; `SITE_ORIGIN` is the origin of `data/config.json` and of the catalog's `site`; `THUMBNAIL_ORIGIN` only with the switch on (R12).
- `apps/manager/tests/interface/media.test.tsx` — the manager's preview takes its files from `SITE_ORIGIN` even with another `site` in the catalog, and a file outside `PREVIEW_IMAGE` or `PREVIEW_CLIP` is not shown (R12).
- No test in `packages/core`. No test of `preload="none"`.

## Known failures

None.
