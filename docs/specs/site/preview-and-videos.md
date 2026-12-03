# Preview and creator videos

> Status: partial · Area: site

## What it does

Each item and each pack can show a preview (the same request without it and with it) and creator videos.
Today no item or pack has a preview: only the empty state shows. 39 items have videos.
The manager uses the same rules (see [drawer-and-media.md](../manager/drawer-and-media.md)). The allowed frames are in R12 of [routes-and-static-export.md](routes-and-static-export.md).

## Rules

### Preview (`previa` field in `data/catalogo.json`, on an item or pack)

R1. `antes` and `depois` are required and with different `src`. `src` in `/previas/<pasta>/<arquivo>`, lowercase names (`a-z0-9._-`, up to 64 letters), extension webp, avif, png, jpg or jpeg.
R2. Each image up to 400 KB. The file must exist in `apps/web/public/previas/`.
R3. `alt` and `altEn` with 10 to 300 letters, on each image and on the clip. `tarefa` and `tarefaEn` with 20 to 500 letters.
R4. `clipe` is optional: mp4 or webm, up to 3 MB, `segundos` an integer from 1 to 20. It plays muted, looped, only on a click on the control, with the `depois` image as the cover.
R5. `credito.autor` required, up to 120 letters. `credito.licenca` is one of these: `proprio`, `CC0-1.0`, `CC-BY-4.0`, `CC-BY-SA-4.0`, `MIT`, `Apache-2.0`, `BSD-2-Clause`, `BSD-3-Clause`.
R6. A license other than `proprio` requires `credito.fonte` with an https link.
R7. An outside address in `src` is refused by `npm run validar`.
R8. Without a preview, the screen shows the empty state with what the item or pack installs and does.

### Videos (`videos` field, on an item or pack)

R10. Only `https://www.youtube.com/watch?v=<11 caracteres>` or `https://www.instagram.com/(p|reel)/<id>/`.
R11. From 1 to 6 videos, without repeats. Each one with `titulo`, `criador`, `canal` and `verificado` (YYYY-MM-DD). `idioma` is `pt` or `en`.
R12. Before the click, the screen shows its own card. Nothing is requested from YouTube or Instagram, not even the thumbnail.
R13. After the click, the official player comes in: `youtube-nocookie.com/embed/<id>` or `instagram.com/<p|reel>/<id>/embed`. It does not autoplay.
R14. The frame uses `referrerpolicy="strict-origin-when-cross-origin"`.
R15. The links to the original video and to the channel are always visible.
R16. Order: videos in the page language first, then the ones with no language, then the ones in the other language.
R17. A pack with `videos` shows up to 4 of them. A pack without `videos` shows the first video of each item, without repeats, at most 4.
R18. The video is never downloaded, cut or hosted here.

### Validation and screen details

R19. An unknown field in `previa` is refused by `npm run validar`.
R20. On screen, the credit shows the author and the license. `proprio` becomes the translated text "feitas pelo Specialist Agent, CC BY 4.0" ("made by Specialist Agent, CC BY 4.0"). With `fonte`, the "fonte" ("source") link goes in.
R21. `titulo` and `criador` with up to 200 letters. An unknown field in the video is refused. The old `video` field on the item is refused.
R22. `canal` on YouTube: `https://www.youtube.com/` with `@nome`, `channel/UC<22>`, `c/<nome>` or `user/<nome>`. On Instagram: `https://www.instagram.com/<perfil>/`.
R23. Below the list, a notice says the player only loads on click.
R24. A video with a link outside R10 disappears from the screen without a warning: it does not go into the list and the card draws nothing.
R25. In My setup's "Mais detalhes" ("More details"), the tutorial link is the item's first YouTube video, in the R16 order. With no YouTube video, it is a YouTube search for `<nome> tutorial`.

## Files

- `packages/core/src/media.ts:37` — accepted links, player, order and pack videos
- `apps/web/src/features/media/Preview.tsx:21` — preview, credit and empty state
- `apps/web/src/features/media/VideoCard.tsx:13` — card, player and list
- `scripts/validate.mjs:68` — preview rules
- `scripts/validate.mjs:109` — video rules
- `apps/web/src/features/setup/SetupRow.tsx:26` — tutorial in My setup
- `apps/web/src/features/setup/youtube.ts:10` — tutorial link or search

## Tests

- `apps/web/test/media.test.tsx` — preview and video rules, card, player, pack and content policy

## Known failures

- No item or pack has `previa` and the `apps/web/public/previas/` folder does not exist.
- The site does not check the preview `src` on screen: it trusts the build's `npm run validar`.
- The preview folder is not tied to the item or pack id, although the message says `/previas/<id>/` (`packages/core/src/media.ts:77`, `scripts/validate.mjs:77`).
- "Different" only compares `src`: the same image with another name passes (`scripts/validate.mjs:85`).
- `clipe.segundos` is only declared: nobody measures the real length of the file (`scripts/validate.mjs:89`).
- A pack accepts up to 6 `videos` in validar (`scripts/validate.mjs:105`), but the screen cuts at 4 without a warning (`packages/core/src/media.ts:67`).
