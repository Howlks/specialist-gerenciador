# Preview and videos of an item or pack

Each item and each pack in the catalog can show, on the site and in the manager:

- a **preview**: the same request made without and with the item (or pack), in two images, and an optional short clip;
- **creator videos** from YouTube or Instagram that show the tool.

Without a preview, the manager shows an empty state that says what the pack or item installs and does; the site leaves the preview out (the pack card, the pack page and the item drawer). Nothing breaks without it.

## Preview

### What to show

Pick **one request** and make it twice, the same way:

1. **Before:** without the item or pack installed (plain Claude Code, for example).
2. **After:** with it installed, same request, same project, same window size.

The difference must be honest: no editing the result, no picking the best of ten attempts only for the "after", and no cutting what went wrong. If the result varies a lot, say so in the task text.

### Files

- They go in `apps/web/public/previas/<id do item ou pack>/` (the item or pack id), for example `apps/web/public/previas/agencia/antes.webp`.
- Images in **WebP** (or AVIF, PNG, JPG) of up to **400 KB** each. A width of 1200 px is enough.
- Optional clip in **MP4 or WebM**, up to **3 MB** and up to **20 seconds**, **without sound** (the site plays it muted; remove the audio track with `ffmpeg -i entrada.mp4 -an -c:v copy saida.mp4`).
- Never use an outside address (`https://...`) or point to the image on someone else's site. The validator refuses it.

### Format in `data/catalogo.json`

```json
"previa": {
 "antes": { "src": "/previas/agencia/antes.webp", "alt": "Página de preços com layout padrão, sem hierarquia visual", "altEn": "Pricing page with a default layout and no visual hierarchy" },
 "depois": { "src": "/previas/agencia/depois.webp", "alt": "A mesma página de preços com tipografia marcante e destaque no plano do meio", "altEn": "The same pricing page with bold typography and the middle plan highlighted" },
 "tarefa": "Pedido nas duas: \"crie uma página de preços com três planos\".",
 "tarefaEn": "Same request in both: \"build a pricing page with three plans\".",
 "clipe": { "src": "/previas/agencia/clipe.mp4", "alt": "A página nova rolando, com as animações de entrada", "altEn": "The new page scrolling, with its entrance animations", "segundos": 12 },
 "credito": { "autor": "Specialist Agent", "licenca": "proprio" }
}
```

| Field | Rule |
|---|---|
| `antes`, `depois` | Required. `src` in `/previas/<id>/` (the folder is the item or pack id), two different files (the validator also compares their content), `alt` and `altEn` with 10 to 300 characters, describing what is shown (not "image 1"). |
| `tarefa`, `tarefaEn` | Required. The request made in both images, from 20 to 500 characters. |
| `clipe` | Optional. Same rules for `src` and `alt`, plus `segundos` (1 to 20). |
| `credito.autor` | Required. Who made the images. |
| `credito.licenca` | Required: `proprio` (made for the project, published under CC BY 4.0 like the rest of the catalog), `CC0-1.0`, `CC-BY-4.0`, `CC-BY-SA-4.0`, `MIT`, `Apache-2.0`, `BSD-2-Clause` or `BSD-3-Clause`. |
| `credito.fonte` | Required when the license is not `proprio`: the https link where the image came from. |

### Third-party images

They only enter with a compatible license (from the list above) and with credit. Before copying:

1. Check the license **of the image**, not only the one of the code. A screenshot from the README of an MIT project usually follows the repository's license; when in doubt, ask the author in an issue and keep the link to the answer in `fonte`.
2. Copy the file to `apps/web/public/previas/<id>/` (never a direct link to someone else's site).
3. Do not crop, do not add a watermark and do not change the meaning of the image. With `CC-BY-SA-4.0`, any change must ship under the same license.
4. Fill in `credito.autor`, `credito.licenca` and `credito.fonte`.

An AI-generated image does not count as "before" or "after": the preview shows the real result of the request.

## Creator videos

### Rules

- Only **YouTube** (`https://www.youtube.com/watch?v=<id>`) or **Instagram** (`https://www.instagram.com/p/<id>/` or `/reel/<id>/`).
- The video must **show the tool** (install, use, compare). No reuploads, compilations or videos that only mention the name.
- Prefer one video in Portuguese and one in English per item (`idioma`: `pt` or `en`). Up to 6 per item and 4 per pack (the most the pack card shows).
- **Never** download, cut or host the video, or the thumbnail. The site shows YouTube's own thumbnail (from `i.ytimg.com`, lazy, with no referrer) under the title and the creator, and the manager shows its own text card, with the same thumbnail only while the feed switch `app.videoThumbnails` is on (`docs/specs/manager/drawer-and-media.md` R27); the official player (`youtube-nocookie.com/embed/<id>` or `instagram.com/p/<id>/embed`) only loads after the click, without autoplay. The link to the original video and the one to the channel are always visible.

### Where suggestions come from

Every Tuesday the **Suggest videos** Action searches the YouTube Data API for new videos about part of the catalog items and comments them on the **Video suggestions · Sugestões de vídeos** issue (see [CURATION.md](CURATION.md#every-week)). A suggestion is only a lead: the rules above still decide, and the check below stays mandatory for every video, suggested or not. The oEmbed answer is the only source of `titulo`, `criador` and `canal`; nothing from the YouTube Data API (titles, channel names, dates, durations from the comment) is ever stored in the catalog, and a daily cleanup deletes the comments after 28 days (by day 29, within the 30 days the YouTube API rules allow).

### Check before adding

For YouTube, oEmbed says whether the video exists and whether the owner allows embedding. Only what answers **200** gets in:

```bash
curl -s -o /dev/null -w "%{http_code}\n" "https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=<id>&format=json"
```

Copy `titulo`, `criador` and `canal` from the `title`, `author_name` and `author_url` fields of the answer (without making anything up) and put the check date in `verificado`. Instagram requires sign-in for oEmbed, so check it by opening the embed link in the browser.

### Format

```json
"videos": [
 { "url": "https://www.youtube.com/watch?v=UtSSMs6ObqY", "titulo": "Learn Ollama in 15 Minutes - Run LLM Models Locally for FREE", "criador": "Tech With Tim", "canal": "https://www.youtube.com/@TechWithTim", "idioma": "en", "verificado": "2026-11-09" }
]
```

In a pack without `videos`, the site and the manager show, for each item, its first video in the page's language order (videos in the page's language first, then the ones without a language, then the others), without repeats, up to 4.

### Privacy and security

- The content policy of the site (meta tag in `apps/web/src/lib/csp.ts`) and the one of the manager (`apps/manager/src/agent/server.ts`) only allow `https://www.youtube-nocookie.com` and `https://www.instagram.com` in a frame (the site also allows Google sign-in and giscus).
- The player frame uses `referrerpolicy="strict-origin-when-cross-origin"`: YouTube receives only the page's origin, never the path. In the manager, the `Referrer-Policy` is the same, because YouTube refuses to play without a referrer.
- Before the click, the only request to YouTube is the thumbnail from `i.ytimg.com`, which sets no cookie: on the site, and in the manager only with `app.videoThumbnails` on. Both drawers only ask for it when the "Vídeos" tab opens, and the manager's packs screen when a pack's "Prévia e vídeos" opens (`docs/specs/manager/packs-screen.md` R16). Nothing goes to Instagram.

## After a change

```bash
npm run validate  # checks previews, files, sizes, licenses and videos
npm test
```
