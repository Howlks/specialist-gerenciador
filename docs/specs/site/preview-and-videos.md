# Preview and creator videos

> Status: ready · Area: site

## What it does

Each item and each pack can show a preview (the same request without it and with it) and creator videos.
Today no item or pack has a preview, so the site shows none and no empty state either. 39 items have videos, all on YouTube.
The manager uses the same rules, without thumbnails (see [drawer-and-media.md](../manager/drawer-and-media.md)). The allowed frames are in R12 of [routes-and-static-export.md](routes-and-static-export.md).

## Rules

### Preview (`previa` field in `data/catalogo.json`, on an item or pack)

R1. `antes` and `depois` are required, with different `src` and different content (the build compares the SHA-256 of the two files, so the same image under another name is refused). `src` in `/previas/<id of the item or pack>/<arquivo>`, lowercase names (`a-z0-9._-`, up to 64 letters), extension webp, avif, png, jpg or jpeg. The clip lives in the same folder.
R2. Each image up to 400 KB. The file must exist in `apps/web/public/previas/`.
R3. `alt` and `altEn` with 10 to 300 letters, on each image and on the clip. `tarefa` and `tarefaEn` with 20 to 500 letters.
R4. `clipe` is optional: mp4 or webm, up to 3 MB. `segundos` is declared by the curator (an integer from 1 to 20) and is not measured: the 3 MB cap is what the build checks on the file. It plays muted, looped, only on a click on the control, with the `depois` image as the cover.
R5. `credito.autor` required, up to 120 letters. `credito.licenca` is one of these: `proprio`, `CC0-1.0`, `CC-BY-4.0`, `CC-BY-SA-4.0`, `MIT`, `Apache-2.0`, `BSD-2-Clause`, `BSD-3-Clause`.
R6. A license other than `proprio` requires `credito.fonte` with an https link.
R7. An outside address in `src` is refused by `npm run validate`. The screen trusts the catalog and does not check `src` again: `scripts/data.mjs` runs the same checks during `npm run build`, so an invalid preview stops the build.
R8. Without a preview, nothing shows in its place: no empty state on the pack card, on the pack page or in the item drawer (`item-drawer.md` R10). The card's box shows only with a preview or a video. With a preview it is "Prévia e vídeos" ("Preview and videos"); with videos only, "Vídeos de quem usa" ("Videos from people who use it"), holding the videos with no heading of their own.
R9. `antes` and `depois` are a small gallery: each thumbnail (lazy, named "Ampliar: <Sem|Com>: <alt>") opens a lightbox in a native `<dialog>`. The arrows move between the images, Esc closes it and the focus returns to the thumbnail.

### Videos (`videos` field, on an item or pack)

R10. Only `https://www.youtube.com/watch?v=<11 caracteres>` or `https://www.instagram.com/(p|reel)/<id>/`.
R11. From 1 to 6 videos on an item and 1 to 4 on a pack (the most the pack card shows, R17), without repeats. Each one with `titulo`, `criador`, `canal` and `verificado` (YYYY-MM-DD). `idioma` is `pt` or `en`.
R12. Before the click, a YouTube video shows its thumbnail, `https://i.ytimg.com/vi/<id>/hqdefault.jpg` (`videoThumbnail`), with `loading="lazy"` and `referrerpolicy="no-referrer"`; the play button sits in its middle, the title and the channel under it. `i.ytimg.com` sets no cookie, and the site's CSP does not limit images, so the CSP did not change; the privacy page says it (`legal-pages.md` R23). Instagram has no public thumbnail: its card draws our own cover. Nothing else is requested from YouTube or Instagram before the click. In the drawer the list only renders in the "Vídeos" tab.
R13. After the click, the official player comes in: `youtube-nocookie.com/embed/<id>` or `instagram.com/<p|reel>/<id>/embed`. It does not autoplay.
R14. The frame uses `referrerpolicy="strict-origin-when-cross-origin"`.
R15. The links to the original video ("Ver no YouTube") and to the channel are always visible. A video with `idioma` shows a PT or EN badge; its title is never translated and carries `lang`.
R16. Order: videos in the page language first, then the ones with no language, then the ones in the other language.
R17. A pack with `videos` shows up to 4 of them. A pack without `videos` shows the first video of each item, without repeats, at most 4.
R18. The video is never downloaded, cut or hosted here.

### Validation and screen details

R19. An unknown field in `previa` is refused by `npm run validate`.
R20. On screen, the credit shows the author and the license. `proprio` becomes the translated text "feitas pelo Specialist Agent, CC BY 4.0" ("made by Specialist Agent, CC BY 4.0"). With `fonte`, the "fonte" ("source") link goes in.
R21. `titulo` and `criador` with up to 200 letters. An unknown field in the video is refused. The old `video` field on the item is refused.
R22. `canal` on YouTube: `https://www.youtube.com/` with `@nome`, `channel/UC<22>`, `c/<nome>` or `user/<nome>`. On Instagram: `https://www.instagram.com/<perfil>/`.
R23. Below the list, a notice says the thumbnails come from YouTube and the player only loads on click.
R24. A video with a link outside R10 disappears from the screen without a warning: it does not go into the list and the card draws nothing.
R25. In My setup's "Mais detalhes" ("More details"), the tutorial link is the item's first YouTube video, in the R16 order. With no YouTube video, it is a YouTube search for `<nome> tutorial`.

## Files

- `packages/core/src/media.ts:37` — accepted links, player, order and pack videos; `:91` — `videoThumbnail` (R12)
- `apps/web/src/features/media/Preview.tsx:19` — `Preview`: preview and credit, nothing without one (R8)
- `apps/web/src/features/packs/PackCard.tsx:152` — `PackCard`: the box only with a preview or a video (R8)
- `apps/web/src/features/media/Gallery.tsx:16` — `Gallery`, thumbnails and lightbox (R9)
- `apps/web/src/features/media/VideoCard.tsx:14` — card, thumbnail, player and list
- `scripts/validate.mjs:92` — preview rules
- `scripts/validate.mjs:148` — video rules
- `apps/web/src/features/setup/SetupRow.tsx:26` — tutorial in My setup
- `apps/web/src/features/setup/youtube.ts:10` — tutorial link or search

## Tests

- `apps/web/test/media.test.tsx` — preview and video rules (the folder named after the id and the same content under two names, R1; 6 videos on an item and 4 on a pack, R11), card with its thumbnail, player, pack and content policy; nothing without a preview, and the card's box: none without a preview and a video, the videos alone without a preview, both with one (R8)
- `apps/web/test/pack-page.test.tsx` — no "Ainda sem prévia" in the "Instalar" tab (R8)
- `apps/web/test/drawer.test.tsx` — gallery and lightbox keys, Esc inside the drawer (R9), the drawer's thumbnails, lazy and with no referrer, and no frame before the click (R12, R13), the language badge and `lang` (R15, R16)

## Known failures

None.
