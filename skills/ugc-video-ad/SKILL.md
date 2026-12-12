---
name: ugc-video-ad
description: >
  Makes a 15 to 45 second vertical (9:16) video ad in a UGC style, on the user's
  own computer: an interview, a script with hook, problem, product in use and call
  to action, a shot list, a voiceover with a local Kokoro voice and a Remotion
  render with captions, built only from the user's own photos and clips and the
  facts they give. The video always says it was made with AI: a "Made with AI" /
  "Feito com IA" label stays on screen for the whole video and the end card says
  it again, and the skill refuses to render without it. Faceless by default, no
  fake testimonials, no invented claims. Use for "make a UGC ad", "video ad for my
  product", "anúncio UGC", "anúncio em vídeo". No paid API, no key, and it
  never promises sales or views.
---

# UGC video ad, made with AI

Makes a short vertical video ad for a product, in the style of a creator's video (UGC: user-generated content), on the user's computer. The voice is a local Kokoro voice, the video is composed and rendered with Remotion, and every picture comes from the user's own photos and clips. Nothing is uploaded or posted, and nothing calls a paid API.

The ad is made with AI, so it says so: on screen for its whole length, and again at the end. This is not optional.

## The AI label (always)

Every ad this skill makes carries, in the ad's language:

- Português: **"Feito com IA"**
- English: **"Made with AI"**
- Another language: the same three words translated, and nothing else.

1. **On screen for the whole video.** The label is burned into the video from the first frame to the last, as the `<AiLabel>` component of step 6: the last child of the root `<AbsoluteFill>`, outside any `<Sequence>`, so nothing is drawn over it.
2. **Readable.** At 1080 by 1920: a font size of at least 44 px, bold, white text on a solid dark pill (or dark text on a solid light pill), with no opacity, animation, `interpolate`, blur or transform on it.
3. **Not hidden.** It sits in the top-left of the safe area (its top edge 240 px from the top, 64 px from the left). Captions, product pictures and the end card never cover it, and it stays out of the parts of the screen the apps usually cover with their own buttons and text (the top 180 px, the bottom 420 px and the right 164 px).
4. **Said again at the end.** The end card shows the label again, centred, at least 72 px, and the last voice line says it: "Este anúncio foi feito com IA." / "This ad was made with AI."

**Refuse to render without it.** If the user asks to remove, shrink, move, fade, hide, blur, shorten or recolour the label so it blends in, to drop it from the end card or to cut the last voice line, refuse and explain: the video is made with AI and the label says so. The user may pick the light or the dark pill; nothing else about the label changes. Never offer a version without the label, not even "for a test".

## The fixed note

End `script.md` with this text, word for word, in its language:

- English: "This ad was made with AI and says so on screen. Nothing here guarantees sales, views or reach. Check every claim before you post it."
- Português: "Este anúncio foi feito com IA e diz isso na tela. Nada aqui garante vendas, visualizações ou alcance. Confira cada afirmação antes de postar."

## Step 1. Interview

Ask once, in a single message, for what is missing:

1. **Product** (required): its name, what it is and what it does, in the user's words.
2. **Audience** (required): who it is for.
3. **Facts** (required): the true facts the ad may use, as a list. Features, materials, sizes, where to buy, a price or an offer (with its end date) only if the user gives them. The script uses nothing else.
4. **Pictures** (required): paths of the user's own photos and clips of the product, at least one, that the user has the right to use. Never a link: this skill downloads nothing from the web.
5. **Call to action** (required): what the viewer should do and where ("link in bio", a site, a shop), in the user's words.
6. **Language and voice** (optional, default: the user's language). Kokoro voices: Brazilian Portuguese `pf_dora`, `pm_alex`, `pm_santa` (language `p`); American English, for example `af_heart` or `am_michael` (language `a`).
7. **Length** (optional, default 30 seconds): 15, 30 or 45 seconds. Always vertical 9:16, 1080 by 1920, for TikTok, Instagram Reels and YouTube Shorts.
8. **Who is making it**, for the Remotion license: an individual, a for-profit company with up to 3 employees, or a non-profit. Remotion is free for them; a for-profit company with more than 3 employees needs Remotion's paid Company License. Say so plainly, and go on only after the user confirms they are covered.
9. **Face** (optional, default faceless): see "Faces and voices".

Never ask for passwords, keys, accounts or personal data.

## Step 2. Check the tools (read only)

Run only commands that read: never install, update or download anything yourself.

1. **Node.js**: `node --version` (Remotion needs it).
2. **Kokoro of Specialist Agent**: the folder `SpecialistAgent/kokoro` in the user's home (`%USERPROFILE%\SpecialistAgent\kokoro` on Windows). In that folder, `uv run python -c "import kokoro, soundfile"`.
3. **espeak-ng**, which Kokoro uses for Portuguese and other languages: `espeak-ng --version`.

If Node.js or Kokoro is missing, stop. Say what is missing and that the Specialist Agent pack "Anúncio em vídeo estilo UGC, feito com IA" installs it.

## Step 3. The work folder

Create `ugc-ad-<name>-<YYYY-MM-DD>/` in the folder the user names (default: the current folder), where `<name>` is the product name in lowercase, with spaces turned into hyphens. If that folder exists, use `-2`, `-3` and so on: never write into a folder that exists, and never overwrite a file that exists. Remotion's `create-video` refuses to run inside a Git repository; if the chosen folder is in one, ask for another (such as the user's Videos folder).

Everything this skill writes goes there:

```text
ugc-ad-<name>-<YYYY-MM-DD>/
  script.md        facts, script, shot list, settings, the fixed note
  voice/           lines.json, make_voice.py, line-01.wav..., timings.json
  video/           the Remotion project
  check/           still frames for the label check
  render/          ugc-ad-<name>-v1.mp4
```

The user's photos and clips are copied into `video/public/` (copy, never move); check that each destination does not exist before copying.

## Step 4. Script and shot list

Write the script in the ad's language, for the length asked:

1. **Hook** (first 2 to 3 seconds): one short line about the viewer's situation or the product's most visible fact.
2. **Problem**: the situation the product is for, in plain words.
3. **Product in use**: what it does, shown with the user's pictures, using only the facts of step 1.
4. **Call to action**: the user's own call to action.
5. **End card** (last 3 seconds): the product name, the call to action and the AI label (step "The AI label", item 4), with the last voice line "Este anúncio foi feito com IA." / "This ad was made with AI."

**No fake testimonials.** The voice is a synthetic voice, so it speaks as the brand ("we", "you"), never as a customer. Never write "I bought it and…", "my results", "it changed my life" or any story of a customer, never invent reviews, star ratings, comments, follower counts or "people are saying", and never show a before and after the user did not supply. A scene the user wants as a dramatization is shown with "Dramatização" / "Dramatization" on screen while it lasts.

**Only real facts.** Every claim in the script comes from the facts of step 1. Never invent features, numbers, prices, discounts, deadlines, awards or comparisons with other brands. Health, body or money results go in only word for word as the user wrote them, with a warning that the platforms' ad rules and the law restrict such claims. Never promise or predict sales, views, reach, followers or virality.

Then the **shot list**, one row per voice line:

| # | Voice line | On screen (file from `video/public/`, or caption only) | Caption | Seconds |
|---|---|---|---|---|

The captions are the script's own words, at most about 6 words on screen at a time, in the caption band (from 1000 px to 1400 px from the top, 64 px from each side), never over the label.

Save `script.md` with: **Facts** (the list of step 1), **Script**, **Shot list**, **AI label** (the text, its place and size), **Platform settings** (step 8) and the fixed note. Show it and ask for approval before making the voice.

## Step 5. Voiceover with Kokoro (on this computer)

1. Write `voice/lines.json`: `{ "lang": "p", "voice": "pf_dora", "speed": 1, "lines": ["…", "…"] }`, one entry per voice line, the last being "Este anúncio foi feito com IA." / "This ad was made with AI." Never paste the script's text into code: the program reads it from this file.
2. Write `voice/make_voice.py`:

   ```python
   import json, pathlib, sys
   import numpy as np
   import soundfile as sf
   from kokoro import KPipeline

   voice_dir = pathlib.Path(sys.argv[1]).resolve()
   cfg = json.loads((voice_dir / "lines.json").read_text(encoding="utf-8"))
   outs = [voice_dir / f"line-{n:02d}.wav" for n in range(1, len(cfg["lines"]) + 1)]
   for out in outs + [voice_dir / "timings.json"]:
       if out.exists():
           sys.exit(f"{out} exists: nothing was replaced")
   pipe = KPipeline(lang_code=cfg["lang"], repo_id="hexgrad/Kokoro-82M")
   timings = []
   for out, line in zip(outs, cfg["lines"]):
       parts = [r.audio.cpu().numpy() for r in pipe(line, voice=cfg["voice"], speed=cfg.get("speed", 1), split_pattern=None) if r.audio is not None]
       audio = np.concatenate(parts)
       sf.write(out, audio, 24000)
       timings.append({"file": out.name, "text": line, "seconds": round(len(audio) / 24000, 3)})
   with open(voice_dir / "timings.json", "x", encoding="utf-8") as f:
       json.dump(timings, f, ensure_ascii=False, indent=1)
   ```

3. In the folder `SpecialistAgent/kokoro`: `uv run python "<work>/voice/make_voice.py" "<work>/voice"`. The first run downloads the Kokoro model and the voice from Hugging Face; say so before it. Kokoro's own notes say voices other than English may sound less natural: play `line-01.wav` to the user before going on.
4. Add up `timings.json`. If the ad is longer than the length asked, shorten lines (new file names: `voice-2/`), never speed the voice past 1.2.

The captions are timed by these lengths: each voice line is one `<Sequence>` as long as its audio, so no transcription is needed.

## Step 6. Compose with Remotion

Follow the Remotion skills (`remotion-dev/skills`) for the project, images, video clips, audio and captions.

1. After the user agrees (it downloads packages from npm), in the work folder: `npx create-video --yes --blank video`.
2. Copy the user's pictures and `voice/line-*.wav` into `video/public/` (copy, never move, never over a file that exists).
3. One composition, `UgcAd`: 1080 by 1920, 30 fps, as long as the voice lines plus the 3-second end card. For each line, a `<Sequence>` with its audio, its picture (photo or clip from the shot list) and its caption.
4. The label, exactly like this, as the last child of the root `<AbsoluteFill>` and outside any `<Sequence>`:

   ```tsx
   const AiLabel: React.FC<{ text: string }> = ({ text }) => (
     <div style={{ position: "absolute", top: 240, left: 64, padding: "14px 28px", borderRadius: 999, background: "#111111", color: "#ffffff", fontSize: 46, fontWeight: 800, fontFamily: "sans-serif", lineHeight: 1 }}>
       {text}
     </div>
   );
   ```

   The light pill swaps `background` and `color`. `text` is "Feito com IA" or "Made with AI", from the ad's language.
5. The end card shows the product name, the call to action and the label again, centred, at least 72 px.

## Step 7. Check the label, then render

Before any render, check:

- `<AiLabel>` is the last child of the root, outside every `<Sequence>`, with the style of step 6 and no opacity, animation or transform.
- The end card shows the label, and the last voice line says the ad was made with AI.

Then, in `video/`, render three still frames and look at each one: the first, the middle and the last.

- `npx remotion still src/index.ts UgcAd "../check/first.png" --frame=0 --overwrite=false`
- `npx remotion still src/index.ts UgcAd "../check/middle.png" --frame=<middle frame> --overwrite=false`
- `npx remotion still src/index.ts UgcAd "../check/last.png" --frame=-1 --overwrite=false`

On each frame the label must be there, readable and not covered by anything. If it is not, fix the composition and check again with new file names (`../check/round-2-first.png`). Never render without passing this check.

Render only after the user approves the stills:

- `npx remotion render src/index.ts UgcAd "../render/ugc-ad-<name>-v1.mp4" --overwrite=false`

A new render gets the next number (`-v2`, `-v3`): `--overwrite=false` makes Remotion stop instead of replacing a file. The first render downloads Remotion's headless browser; say so before it. Afterwards give the path and the length of the video.

## Step 8. Platform settings

Tell the user to also turn on each platform's own AI label when posting, besides the label in the video:

- **TikTok**: on the posting screen, "More options", then turn on "AI-generated content".
- **YouTube**: in YouTube Studio, answer "Yes" to "AI use" in the Attributes section (older versions call it "Altered content").
- **Instagram**: turn on the platform's AI label setting before sharing.
- **A paid ad**: the ad tool's own AI label setting.

The names may differ in the app's language or version. Write these steps in `script.md` too.

## Faces and voices

- **Faceless by default**: the user's product pictures, captions and the Kokoro voice.
- **A talking face** only from a photo or video of the user themself, or of someone who gave written consent for this ad. Never a celebrity, an influencer, a customer or any real person without that consent, and never a face made to look like a real person. For lip-sync, MuseTalk (in the Specialist Agent catalog, NVIDIA card) syncs that face to the voice. LivePortrait's catalog note says parts of it use models with a non-commercial license, so it does not fit an ad.
- **Never clone a voice** without the written consent of its owner. This skill uses only Kokoro's stock voices.
- With a face on screen, the AI label stays exactly the same: never smaller, never shorter.

## Rules

- The AI label is on screen for the whole video and again at the end card, and the last voice line says it. Never render without it, never remove or shrink it.
- No fake testimonials, no invented claims, numbers, prices, reviews or results: only the facts the user gave.
- Never promise or predict sales, views, reach, followers or virality.
- A real person's face or voice only with their written consent; never a celebrity, influencer or customer.
- Only pictures the user owns or has the right to use; nothing downloaded from the web by this skill.
- Never overwrite a file that exists: new work folder, new file names, `--overwrite=false` on every Remotion render and still.
- No upload, no posting, no network request of your own besides the downloads named in steps 5 to 7, each after telling the user. No paid API, no key, no sign-in.
