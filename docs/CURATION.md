# Catalog curation

## Showcase rules

- A project enters with 500 stars or more and an install method checked in the README.
- Claude Code mods, plugins and skills can enter earlier, with the new-project warning, because they are recent. The weekly discovery searches plugins and skills from 300 stars for this reason.
- A project stale for more than a year gets the "sem atualização" (stale) seal. An archived project leaves the packs; the item can stay in the catalog so the manager tells those who already have it that it was discontinued.
- Support and affiliate links never change any of this.
- A dual-use project (reverse engineering, malware analysis, security testing, mods that change installed games) enters marked as **advanced use**, with the risk warning. See below.

## Every week

On Thursday, the **Discover projects** Action opens an issue with candidates. For each one:

1. Read the README, the license and the way to install on Windows and on Mac.
2. If it gets in, add the project to `data/catalog.json` (see the format below).
3. If it does not fit, put the `dono/projeto` (owner/project) in `data/ignored.json` so it does not show up again.
4. Run `npm run update-stats` (with `GITHUB_TOKEN`) or wait for Monday, and then `npm test`.

On Monday, the **Update catalog** Action updates the stars and opens "Catalog review · Revisar no catálogo" when something needs a look: renamed, archived and not found repositories, and the section **Subida fora do ritmo** (Gain far above the usual pace). That section lists the repositories that gained at least 50 stars in the week and at least 5 times their usual weekly pace. They can lead the "Em alta na semana" order on the site and in the window, so check each one: a launch or a viral post is fine; signs of bought stars (a jump with no release, no news and no new issues) mean the item leaves the catalog or gets a curation note. Nothing is hidden automatically (`docs/specs/operations/stats-update.md` R23).

On Tuesday, the **Suggest videos** Action looks on YouTube (YouTube Data API) for new videos about a sixth of the items, the ones with fewer than 6 videos, in a rotation by `id` that covers them all every 6 weeks, and comments up to 3 per item on the standing issue **Sugestões de vídeos** (label `videos`). It is only a list: nothing enters the catalog, the site or the manager on its own. For each video you want:

1. Open it and check that it shows the tool (the rules in [PREVIEW.md](PREVIEW.md#creator-videos)).
2. Run the oEmbed check and copy `title`, `creator` and `channel` from its answer, never from the comment: the YouTube Data API data never goes into the catalog.
3. Add it to the item's `videos` with the check date in `checked`.

Each comment is deleted after 28 days by a cleanup that runs every day, so it is gone by day 29 (the YouTube API rules keep that data at most 30 days); decide within four weeks. A video not taken does not come back while its comment is up, but it can come back in a later run once the comment is gone. A very long comment leaves the last items out and says which; run them again with `items`. For a backfill, **Actions > Suggest videos > Run workflow** takes up to 24 ids in `items` and a window in days in `since_days` (1 to 365). When an item's name alone finds unrelated videos (a common word), give it a `videoQuery` (see the table below).

## Project suggestions

Each "Suggest a project · Sugerir um projeto" issue gets one comment from the **Project reading** Action, edited when the issue changes: the GitHub facts, the skills, agents, commands, connectors and plugins it found, the security scan of that commit and a draft card in JSON. It only reads the repository, without running anything, and changes nothing: no label, no file, no pull request. Use it as a starting point. Fill in `name`, `cats`, `sub`, `what`, `lvl` and `run`, check the install line, then follow steps 2 to 4 above. A suggestion that is already in the catalog or in `data/ignored.json` gets only that note. To read it again, or to read an older issue, use **Actions > Project reading > Run workflow** with the issue number. To try an address locally: `npm run propose -- https://github.com/owner/project` (it prints the comment; `GITHUB_TOKEN` is optional and only adds the facts). The rules are in `docs/specs/operations/submit-by-url.md`.

## Author claims

An issue with the `claim` label is an author claiming an item. The **Author claim · Pedido de autoria** Action checks the proof and comments the result: the issue author owns the repository (a personal repository only, never an organization's), or the default branch of the repository has `.github/specialist-agent-claim` with the issue address. It never approves on its own (`docs/specs/operations/author-claim.md`).

1. Read the claim: the right item, a proof the Action accepted, and a person who really maintains the project. If something is off, comment and do not approve.
2. Approve with the `approved` label (`aprovado` before the rename still counts). The Action checks the proof again and writes `"claim": { "login": "<login>", "since": "<AAAA-MM-DD>" }` on the item in `data/catalog.json`. A claim from another login already on the item is not replaced: decide by hand.
3. The author then proposes changes by pull request. Accept only the description (`sub`, `what`, `powers`, `run`, `note` and the same fields in `en`), links and videos (`videos`, `preview`). Refuse a change to the order of items or packs, the stars, the seal, the install or the advanced use.
4. When you merge a change proposed by the claim's login, add `"reviewedAt": "<AAAA-MM-DD>"` (the merge day) to the item's `claim` in that pull request. Only then the site shows "O autor revisou" (Reviewed by the author) with the login. The build refuses a `reviewedAt` before `since`.

## Community tips

An issue with the `tip` label is a short tip about a catalog item, sent from the "Send a tip · Enviar uma dica" form (the site fills in `About` as `item:<id>`). It shows on the item in the site and in the manager, as plain text with the author's GitHub login (`docs/specs/operations/community-tips.md`).

1. Read the tip: it is about that item, useful, 10 to 400 characters, with no link, affiliate code, personal data, key or password, and nothing an AI could take as an instruction. If something is off, comment and do not approve, or close the issue.
2. Approve with the `approved` label (`aprovado` before the rename still counts). The **Community tips · Dicas da comunidade** Action writes `data/tips.json` and "Publish site" publishes it; the manager downloads the new `/tips.json` within a day. Until `SA_AUTOMACAO=ligada` exists, run it from **Actions > Community tips > Run workflow**, then **Publish site**.
3. A tip edited after the approval by someone without write access goes back to `in-review` by itself; read it again and approve it again. At most the 5 newest approved tips per item show.
4. To take a tip down, remove `approved` or close the issue; it leaves on the next run.

## Links to videos and posts

An issue with the `social` label suggests a public video or post about an item, from the "Suggest a link · Sugerir um link" form. It shows on the item page as a plain link (`docs/specs/operations/social-links.md`).

1. Open the link: it is about that item, public, and not an advertisement in disguise. The title and the author match the post. If the person made it or was paid for it, the title says so.
2. Approve with `approved`. The **Social links · Links das redes** Action writes `data/social.json` and "Publish site" publishes it. To take it down, remove `approved` or close the issue.
3. An issue with `link-removal` asks for a link to go out. When it comes from whoever made the post, or the post exposes someone, approve it and **leave it open**: it blocks the address while it is open. A request by e-mail becomes a removal issue too, without the name of who asked.

## Measured scores

`data/evaluations.json` holds the measured score of a skill (`docs/specs/core/eval-score.md` R1, R2). The file does not exist until someone runs a real evaluation: at least 5 runs without and 5 with the skill, same task and same model. Never write a guess, a number from the author of the skill or one from another model. The data build stops on a missing field, an unknown one or an item that is not a skill.

## Creator courses

An issue with the `course` label is a creator asking to show a course on their page and in "Creator courses" on the community page (`docs/specs/site/creator-courses.md`). Check that the channel is the one the catalog links and that the person speaks for it (a link to the issue from the channel's description or a pinned comment is enough), open the sales page, then add `{ "channel", "title", "url", "lang" }` to `data/creator-courses.json`, with `"en": { "title" }` when the course has an English title. Set `"affiliate": true` only when the link is an affiliate link of the person who keeps the project; the page then shows the affiliate notice. The `url` is the creator's own sales page, or the affiliate link their program gave: never a shortener, a redirect or a tracker of ours. The data build stops on a channel the catalog does not link and on a fourth course for one channel.

## Supporters

A request comes as an issue from the supporter form (`supporter.yml`, label `curation`). Add an entry to `data/supporters.json` only after checking the support (Pix received, or the GitHub Sponsors list) and only with the consent box ticked: `name` as asked, `since` as `AAAA-MM`, `via` (`pix`, `sponsors` or `other`) and `url` only if they gave an https link. Never write an amount, e-mail, Pix key or any payment detail; the file refuses any other field. If the issue carries personal data, edit it out before closing. Remove the entry the same day the person closes the issue or asks to leave. Rules: [specs/site/supporters.md](specs/site/supporters.md).

## Catalog changes feed

`data/changes.json` keeps what changed in the catalog: items added, removed, with a new seal, version or name, and items that stopped (archived or with no push for a year). The catalog and security robots update it on each run (`node scripts/changes.mjs`, or `npm run changes`), comparing with the snapshot in the same file, and the site publishes it as `/feed.xml`. Do not edit the file by hand; an item added by a merge shows in the feed on the next robot run (`docs/specs/operations/catalog-changes-feed.md`).

## Released commit

The **Catalog security** Action reads the repository of every catalog item, of any kind, at its HEAD and records in `data/security.json` the full commit it read, how many files it read and their hash, with 30 days of history. `security.commit` names the **released** commit (`released`), not the newest one: a new commit is released after 7 days (the same day for an official item) if it did not bring a code finding above information that the released one does not have. While installs still take HEAD, the seal also shows the newest reading's new findings, so a risk in a held commit still puts the item at risk and fails the pull request check.

- A held commit shows in the run log as `>  <repo> · retido <7 hex> (<finding> <file>)` and stays in the repository's `history`. Read the finding. If it is a false alarm, add the full commit to `release` in the review of one of the repository's items in `data/security-review.json` (for example `"release": ["<40 hex>"]`, next to `level` and `note`): its findings no longer hold that commit nor a later one with the same finding. If it is real, take the item out of the catalog.
- To block an item without taking it out of the catalog, add `"blocked": true` to its review in `data/security-review.json`, with the reason in `note` and `noteEn`: the screens show it after "Bloqueado pela curadoria" ("Blocked by curation"). `level` is optional; without it the seal keeps the scan's level. A blocked item stays in the catalog and in its packs, its install plan has no steps, and the site, the manager, the terminal and the connector do not install it. Remove the field to unblock it (`docs/specs/planned/security-phase-2.md` R13).
- After a rules change (`RULES_VERSION`), only HEAD is read again. A released commit that is no longer HEAD keeps the findings of the old rules, and a finding only the new rules see holds every newer commit. Before the merge, review the items whose seal changed, and after the run look for `retido` lines: release the false alarms with `release`.
- Each reading also counts what it did not read (`reading`: files over 300 KB, files past the 1,500 cut, binaries and code in languages the patterns do not cover), and the catalog shows it as `security.reading` with `coverage` (`full`, `partial` or `none`) and `source` (`repo` when the install copies the repository, `outside` when it installs a package or program from elsewhere). A repository above `curation.sizeLimitKb` (KB, in `data/config.json`) is not cloned and shows as `skipped`.
- When the released commit moves, `released.changes` (and `security.changes` in the catalog) summarizes what changed since the previous released commit: instruction files and lines, files added and removed, new or changed `package.json` scripts, the `allowed-tools` entries and hook events it starts to ask for (`access`) and new finding ids. Read it before trusting a release of an item that changed its instructions, its install scripts or what it asks for.
- After rules 4 (every item read, Go, Ruby, Rust, PHP, `package.json` install scripts and binaries), run `node scripts/security.mjs --forcar` locally once, commit the new `data/security.json` in the pull request and review the items that move to `risk` or `warning` before the merge.

## Format of a project

```json
{
 "id": "ollama",
 "name": "Ollama",
 "repo": "ollama/ollama",
 "kind": "app",
 "cats": ["local"],
 "env": ["app"],
 "sub": "IA no seu PC, de graça",
 "what": "Uma ou duas frases sobre o que faz, para quem não é técnico.",
 "lvl": "easy",
 "req": { "v": 0, "r": 8, "ram": 16, "gpu": "any", "cpu": 1 },
 "models": 1,
 "need": [],
 "i": { "t": "one", "win": "irm https://ollama.com/install.ps1 | iex", "mac": "curl -fsSL https://ollama.com/install.sh | sh" },
 "run": "No terminal: ollama run llama3.2"
}
```

| Field | What it is |
|---|---|
| `kind` | Type: `plugin`, `mod`, `skill`, `mcp`, `app`, `lib` or `cli` |
| `cats` | Categories (list in `categories` at the start of the file) |
| `env` | Where it works: `chat` (Claude in the browser), `ccweb` (Claude Code on the web), `ccpc` (Claude Code on the PC), `app` (program on the PC) |
| `lvl` | Level: `easy`, `medium` or `advanced`, written exactly like a key of `levels` (the Portuguese name) and of `en.levels` (the validator refuses any other value) |
| `req` | GPU: `v` minimum and `r` ideal in GB, `ram` in GB, `gpu` (`nvidia`, `nv+apple` or `any`), `cpu: 1` if it runs on the processor, `cpuFast: 1` if it runs well on it |
| `os` | Only when a system is missing, for example `{ "mac": 0 }` |
| `need` | What the installer puts in first: `git`, `uv`, `node`, `ffmpeg`, `espeak`, `docker`, `claude` |
| `deps` | Other catalog projects that must come along |
| `official`, `house` | Official seal (made by the company that owns the product: Anthropic, Unity, Epic, Roblox, Supabase...) and in-house project seal |
| `note` | Something important, such as a non-commercial license |
| `powers` | From 2 to 4 short sentences with what you can do with the project. They show in "Mais detalhes" (More details) in My setup. English in `en.powers`. |
| `videos` | Optional, also in packs. Creator videos on YouTube or Instagram: `[{ "url", "title", "creator", "channel", "language", "checked" }]`. See [PREVIEW.md](PREVIEW.md#creator-videos). |
| `videoQuery` | Optional, items only, 3 to 80 characters. The search term of the weekly video suggestions in place of the name (for example `"Open WebUI ollama"`). Curation only: the public catalog drops it. |
| `preview` | Optional, also in packs. The same request without and with the item: `before` and `after` images, an optional short clip and a credit with license. See [PREVIEW.md](PREVIEW.md). |
| `detect` | Optional. How the manager recognizes the program on the computer: `{ "cmd": ["ollama"], "paths": { "mac": ["/Applications/Ollama.app"], "win": ["%LOCALAPPDATA%\\Programs\\Ollama\\ollama.exe"] } }`. Plugins, skills, connectors and folders are recognized by themselves from the install commands. |
| `advanced`, `risk`, `network` | Advanced use. See [Advanced use](#advanced-use). |
| `en` | English texts: `name` (only when the name is translatable), `sub`, `what`, `run`, `note`, `msg`, `msgWin`, `msgMac`, `risk`, `network`. Without the field, the site and the manager show the Portuguese. |

### Install types (`i.t`)

| Type | Fields | What the installer does |
|---|---|---|
| `cmd` | `c` (list) | Runs the commands in order |
| `one` | `win`, `mac` | One command per system |
| `pip` | `dir`, `pkgs` | Creates a Python environment with uv and installs the packages |
| `repo` | `url`, `dir`, `all`, `venv`, `pipLocal`, `msg` | Clones the repository and runs the steps |
| `skilldir` | `url`, `dir` | Clones a skill into `~/.claude/skills` |
| `agentfile` | `url`, `dir`, `agents` (`file`, `name`, `tools`, `model`) | Clones the repository and copies its agent files to `~/.claude/agents`; `tools` and `model` must repeat the file's header |
| `rulefile` | `file`, `commit`, `sha256` (only for the kind `rule`) | Nothing by itself: gives the `rules install <id>` command, which downloads the file at that commit and checks its bytes. Read the whole text at the commit before writing the three fields |
| `open` | `win`, `mac`, `msg` | Opens the download page (manual step) |
| `info` | `msg` | Only shows an instruction (manual step) |

## Format of a pack

```json
{
 "id": "ia-local",
 "name": "IA grátis no seu PC",
 "goal": "Uma frase sobre o que o pack resolve.",
 "theme": "local",
 "pitch": "A frase de venda, do jeito que vai no anúncio: Quer usar IA de graça e sem internet?",
 "mods": ["ollama", "open-webui", "anythingllm"],
 "en": { "name": "Free AI on your PC", "goal": "...", "pitch": "..." }
}
```

| Field | What it is |
|---|---|
| `theme` | One of the themes in `themes` at the start of the file: `terminal`, `games`, `design`, `media`, `dev`, `local`, `reverse` (advanced use only) or `reference` (reference setups only). The site and the manager filter the packs by it. |
| `pitch` | A short marketing line, highlighted on the pack card. |
| `advanced`, `risk` | Advanced-use pack, with the pack's risk warning. See [Advanced use](#advanced-use). |
| `en` | The name, the goal, the pitch and the `risk` in English. |

## Reference setup

A reference setup shows how a well-known person or team sets up their AI, as a pack built by curation from a public source (`docs/specs/core/reference-setups.md`). It installs like any pack.

```json
{
 "id": "remotion-video-setup",
 "name": "Vídeo com código, do jeito da Remotion",
 "goal": "...",
 "theme": "reference",
 "mods": ["claude-code", "remotion-skills"],
 "source": { "author": "Remotion", "url": "https://www.remotion.dev/docs/ai/claude-code", "title": "Make videos with coding agents", "checked": "2026-12-12" },
 "summary": "O resumo da curadoria, com as palavras dela.",
 "missing": ["Remotion"],
 "en": { "name": "...", "goal": "...", "summary": "Curation's summary, in its own words." }
}
```

1. **Source.** Only a public page anyone can open with no sign-in: the person's or team's own post, repository or docs. Read it whole before writing; never cite a page you did not read, and never name a person without a public source that says it. No private data of anyone.
2. **Items.** `mods` has 2 to 15 catalog items the source really uses or tells you to install. What the source uses and the catalog does not have goes in `missing` (1 to 8 names, as the source writes them). Never add an item the source does not name.
3. **Summary.** `summary` and `en.summary`, 40 to 600 characters, in curation's own words: no copied sentence, file or picture. Say what the source does, not what you think of it. Never "seguro", "segura", "safe", "secure", "oficial", "official" or "aprovado pelo autor": the screens already say the setup is curation's, not the author's.
4. **Link and date.** `source.url` is `https://`, with no user or password and a real host. `checked` is the day you read it. The build lists a source older than 180 days after "Catálogo ok": read it again, update `mods`, `missing`, `summary` and `checked`, or remove the pack.
5. **Takedown.** When the author asks to remove or change a setup, do it the same day, with no questions.
6. **Cover.** Draw `apps/web/public/covers/<id>.png` like the other covers (no text, nothing taken from the source); without one, the theme cover `theme-reference.png` shows. Then run `npm run added`.

## In-house skill

A skill made by Howlks lives in this repository, in `skills/<id>/SKILL.md`, and enters the catalog as an in-house item (`docs/specs/operations/house-skills.md`). Never create another repository for it.

1. **Folder.** `skills/<id>/SKILL.md` with `name: <id>` and a `description` in the front matter, and no `allowed-tools`. Examples go in `skills/<id>/examples/`.
2. **Item.** `repo: "Howlks/specialist-gerenciador"`, `kind: "skill"`, `house: 1`, `need: ["node"]` and `"i": { "t": "cmd", "c": ["npx -y skills@1.9.1 add Howlks/specialist-gerenciador --skill <id> -a claude-code -g -y"] }`, with the texts in Portuguese and English like any item. It follows the same rules as the showcase, including the new-project warning.
3. **Seal.** The scan reads the whole repository, and its own rules file gives findings. Add a review to `data/security-review.json` that names where they come from and keeps `"level": "warning"`; an in-house item is never reviewed to `ok`.
4. **No promise.** No text of the skill, the item or its pack promises or guarantees a result; a sentence about a guarantee always negates it ("nada garante", "with no promise"). `tests/test-house-skills.mjs` checks it.
5. **No cost.** No paid API, key or sign-in. An optional step that uses the user's own API key goes only through a CLI command the user runs in their own terminal, with a hidden prompt (as `brand-in-ai-answers` does with `geo ask`, `docs/specs/core/cli-geo-ask.md`); the skill never asks for a key and never runs it. Then run `npm run added` and `node --test tests/test-house-skills.mjs`.
6. **Heavy work on the PC.** When the skill runs a local program that needs the GPU or memory (as `video-cuts` runs Whisper), set `"req": { "from": "<that item's id>" }`, so the site and the manager show that item's PC verdict on the skill. Keep `need: ["node"]`, put the program in the same pack and never let the skill install it.
7. **Made with AI.** A skill that makes media other people will see (video, image, voice) shows in the media itself that it was made with AI, for its whole length, and never offers a version without that label (as `ugc-video-ad` does with "Feito com IA" / "Made with AI"). A real person's face or voice only with their written consent, and no fake testimonial. The test names the label and the refusal.
8. **Platform rules.** A skill that writes for a platform with its own rules (a marketplace, an ad network) cites in its spec the official pages and the day they were read, keeps out any rule it could not read on an official page instead of guessing it, and never invents a fact about the product: what the user did not give is marked to confirm (as `marketplace-listing` does with "a confirmar"). The test names the limits and the forbidden words it applies.
9. **Speaking for a business.** A skill that writes what a business sends its customers (replies, quotes) takes prices, deadlines, payment terms and policies only from a facts file the user fills in, marks the rest "a confirmar", leaves every sum to a script the test runs, drafts but never sends, and offers a person in every reply (as `customer-replies` and `quote-builder` do with `fatos-do-negocio.md`). It asks for no card number or password and writes no customer data to a file. The test names the refusals and runs the script.

## Advanced use

Projects that can cause harm when used carelessly or without permission stay in the catalog marked as **advanced use**. Today these are the `reverse` theme (the 5 packs) and the items `remnux-mcp`, `ctf-skills`, `apktool`, `frida`, `objection`, `android-re`, `reverse-api`, `mitmproxy2swagger`, `universal-modder` and `x64dbg-mcp`.

```json
{
 "id": "x64dbg-mcp",
 "advanced": 1,
 "risk": "O perigo, em uma ou duas frases, e como se proteger.",
 "network": "Só quando o programa abre uma porta na rede: o que fica exposto e como restringir.",
 "en": { "risk": "...", "network": "..." }
}
```

| Field | What it is |
|---|---|
| `advanced` | `1` turns on the warning. Applies to items and to packs. |
| `risk` | Required with `advanced`. From 20 to 500 characters, for non-technical users: what can go wrong and the rule of use. English in `en.risk`. |
| `network` | Items only, and only when the program listens on the network by default: what is exposed and the step to restrict it (for example, switching to `127.0.0.1`). English in `en.network`. |

An item that only exists in advanced-use packs (such as Ghidra, which is only in the `reversa-*` packs) inherits the pack's warning, even when installed alone, through an SA- code or through "complete pack". An item that is also in a regular pack (such as Chrome DevTools) does not inherit it.

Where the warning shows:

- **Site:** "Uso avançado" (Advanced use) seal on the card, full warning on the item page, warning on the pack card (including a regular pack that has a marked item) and in the install panel of My setup.
- **Manager:** seal in Discover, in the drawer and in the pack; in the install plan, the install button is only enabled after the "Li os avisos de uso avançado" (I read the advanced-use warnings) checkbox.
- **Terminal:** the warning prints before the install question. With `--yes`, the terminal refuses and asks for `--yes --advanced`. `catalog <id>` and `combos` show the seal, and the MCP connector returns the warning in `get_item` and `install_plan`.

Before saving, run `npm test`. It warns about a repeated id, a wrong category, a pack with an item that does not exist, an incomplete install and an advanced-use warning without the Portuguese or English text.
