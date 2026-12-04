# Home page

> Status: ready · Area: site

## What it does

The site's first page. It shows, with an example conversation, what the person gets when they connect Specialist Agent to their AI, lets them browse the catalog and find a pack, explains the three steps to start and answers the common questions.
The order, from the top: hero with the example conversation, "Funciona com" (Works with), the browse block, "Como funciona em 3 passos" (How it works in 3 steps), one click, ready-made packs, "Peça direto para a sua IA" (Ask your AI directly), why trust us, catalog highlights, the community, the support banner, the questions and the closing band.

## Rules

### Hero

R1. The hero has a short eyebrow, the headline, one paragraph with the number of catalog projects, two buttons and a one-line note (free, open source, nothing installs without the person's OK). The first button is "Instalar o Specialist Agent" (Install Specialist Agent), which opens the "Como instalar" window, when the agent is published and the page is not on a phone ([one-click.md](one-click.md) R11); otherwise it is "Ver packs prontos" (See ready-made packs), to `/packs`. The second is "Conectar à sua IA" (Connect to your AI), a link to step 3 (`#connect`), when version 3 or newer of the CLI is on npm; otherwise it is "Explorar o catálogo" (Explore the catalog), to `/explore`.
R2. Next to the text (under it, up to 1100 px wide) is the example conversation, labelled "Exemplo de conversa" (Example conversation). Above its window there are two tab rows: the scenario ("Site 3D", "Vídeo dublado", "Jogo na Godot", "IA no seu PC") and the AI ("Claude Code", "Cursor", "Codex").
R3. Each scenario is a catalog pack, by id: `agencia`, `dublagem`, `jogos-godot` and `imagem`. A scenario whose pack is missing from the catalog stops the page and its test, so a removed pack cannot leave a dead example.
R4. The window plays the script of the scenario: the person's request, typed in; one line per connector call, each with a check and a short result; the result clip; and a closing line with what to ask next. The calls are `search_catalog` (the pack name and its item count), `check_pc` (how an example PC runs the items), `install_plan` (the item names and "nada roda sem você confirmar", nothing runs without your OK) and `open_in_app` (the items installed after the person confirmed in the manager). The pack name, the item names and the counts come from the catalog, in the page language, never from fixed text.
R5. The `check_pc` line uses a fixed example PC (Windows, NVIDIA with 8 GB, 16 GB of RAM) and says "PC de exemplo" (Example PC); it never shows the visitor's own PC. The verdict of each item is the core's (`verdictCode`), with a Claude add-on counted as running well.
R6. The AI tab changes only the look of the window: a terminal for Claude Code, dark in both themes; an editor with the chat on the right for Cursor, whose editor part hides when the window is narrower than 620 px; and a chat page for Codex. The looks are generic shapes with the product name as text only: no logo and no copied interface. ChatGPT is not offered: the connector runs only over stdio on the computer ([../core/mcp-connector.md](../core/mcp-connector.md) R1), which the ChatGPT app does not reach.
R7. Both tab rows follow the tabs pattern of R21. The window is one tab panel, labelled by the selected scenario and the selected AI.
R8. Motion: the script plays only while at least 20% of the demo is on the screen and the browser tab is visible. Until the person picks a tab, the scenarios take turns, and the turn waits while the pointer or the keyboard focus is on the demo. Picking a scenario starts its script from the beginning and stops the turns; picking an AI keeps the point of the script.
R9. With "reduce motion" (`prefers-reduced-motion: reduce`), the window shows the final state at once, with no typing, and the clip stays stopped on its poster with a play button.
R10. One clip per scenario: muted, looping, `playsinline`, webm first with an mp4 fallback and a webp poster, at most 600 KB per file, all listed in one data file (`DEMO_MEDIA`) so that a real recording can replace them. The video element exists only once the request is typed, and before the clip shows only its poster loads (`preload="none"`). Its box keeps the 16:9 proportion before the video loads and all four scripts take the same space, so nothing below the window moves when the script plays or the scenario changes. A button on the clip plays or pauses it.
R11. Each clip has a caption that says what it shows and that it is an illustration of the kind of result made for this page, never a recording of the pack.

### Works with

R12. "Funciona com" lists each `target` value of the core (`TARGETS`, in that order) that has at least one project, with its label in the page language and its count. The count is the one Explore shows for that value with no other filter, so projects under the star threshold stay out. Each one opens `/explore` filtered by it, with the URL the core writes (`toParams`).

### Browse

R13. The browse block ("Explore N projetos", Browse N projects) starts with the "O que você quer fazer com IA?" field ([find-your-pack.md](find-your-pack.md) R20) across the whole width, with one line under it that says how it works: word matching in the browser, with no AI, and the text does not leave the computer. The field points to that line (`aria-describedby`). N is the count Explore shows with no filter.
R14. Under the field: the categories, "Tudo" (All) and each `use` value of the core (`USES`, in that order) with at least one project, each with the count Explore shows for it with no other filter. The chosen category shows its six most starred projects as cards of the same layout (kind icon, name, owner, kind, two lines of what it does, stars and the short line) and the "Ver tudo" (See all) link to `/explore` filtered by it, with the URL the core writes (`toParams`). The card name opens the item drawer. The categories are toggle buttons (`aria-pressed`) in a column on the left; up to 760 px they become one row of chips that scrolls sideways.

### Three steps

R15. "Como funciona em 3 passos" is a numbered list of three cards of the same height, in a row past 980 px and stacked below: (1) install Specialist Agent, (2) check the PC, (3) ask the AI or click install. Each heading starts with "Passo N:" (Step N:) for screen readers.
R16. Step 1 carries `id="instalar"`: the installed manager opens `<site>/#instalar` to update by hand ([../manager/agent-self-update.md](../manager/agent-self-update.md) R13), so that address keeps its name and lands on the install command. With the agent published: the install command of the system, with its tabs and the copy button, "Ver como instalar" (See how to install) and "Abrir o gerenciador" (Open the manager), which a phone does not show ([one-click.md](one-click.md) R20). Without the agent: "Ir para Meu setup" (Go to My setup) and, with version 3 on npm, `npx specialist-agent` ([one-click.md](one-click.md) R13).
R17. Step 2: the My PC summary and, when the PC is known, how many projects that run on the computer (`app` in `env`, at or above the star threshold) run well, at the limit or do not run, as a bar with its legend. Its buttons are "Ajustar meu PC" (Adjust my PC) and, with a known PC, "Ver só o que roda" (See only what runs), to `/explore?fits=1`.
R18. Step 3 (`id="connect"`), with version 3 or newer of the CLI on npm, shows the command that turns on the MCP connector in Claude Code, the same one `specialist-agent help mcp` prints: `claude mcp add --scope user specialist-agent -- npx -y specialist-agent mcp`, with a copy button. On Windows (the My PC system, otherwise the browser's) `cmd /c` comes before `npx`, as in the installer. A note gives the connector command for Cursor, Codex and other MCP agents. Without the CLI on npm the step only says to pick a pack and click Install. The step always ends with the link to `/packs`.

### Showcases

R19. "Peça direto para a sua IA" only shows with version 3 or newer of the CLI on npm. It has six requests to copy, each with what the connector does with it: search the catalog and packs, check the PC, show the install plan without running it, read an item's security analysis, find the skills stored in the library and preview a profile. Copying says so in a toast; when the browser blocks the clipboard, the text is selected for the person to copy.
R20. The highlights have three tabs, six projects each: most starred (one per repository), new and already popular (at or above the star threshold, newest first) and Claude Code mods (most starred). A tab with no project does not show. The link next to the title follows the tab: `/explore`, Explore sorted by newest, and Explore with the `mod` kind and new projects shown.
R21. Tabs follow the WAI-ARIA tabs pattern: only the selected tab is in the tab order, the arrow keys move between tabs (wrapping around) and select them, Home and End go to the first and the last.
R22. The community section shows only with at least one approved pack ([community.md](community.md) R8).
R23. The questions open one by one (`details`). Each answer may end with a link: a site page (`/support`, `/how-it-works`, `/explore`) or a legal page in the page language (`legalLink`).
R24. The answers never call a seal "seguro" (safe): the seal question says the checks catch common problems and guarantee nothing ([security-and-seals.md](security-and-seals.md)).

### Closing band and widths

R25. The page ends with a closing band before the footer: a headline, one line and the two hero buttons (R1).
R26. No section is wider than the screen at 360, 390, 768, 1024, 1440 and 1920 px, in the dark and the light theme. Grids use `minmax(0, 1fr)` or `min(100%, N)` columns, long words and commands wrap, and the only thing that scrolls sideways is the row of category chips (R14). The one-click comparison table becomes one block per row up to 640 px, with the row name on its own line.

## Files

- `apps/web/src/features/home/Home.tsx:43` — order of the sections; `:52` — community only with packs
- `apps/web/src/features/home/Hero.tsx:15` — `StartButtons`, the buttons of the hero and the closing band (R1); `:45` — `Hero`
- `apps/web/src/features/home/demo/scenarios.ts:22` — `SCENARIOS`, each one a pack (R3); `:33` — `AIS` (R6); `:42` — `EXAMPLE_PC` (R5); `:74` — `buildScript`, the lines from the catalog (R4); `:99` — `timeline`
- `apps/web/src/features/home/demo/media.ts:15` — `DEMO_MEDIA`, the clip files (R10)
- `apps/web/src/features/home/demo/HeroDemo.tsx:29` — `Tabs` (R7, R21); `:64` — `Clip` (R10); `:168` — `Chrome`, the look of each AI (R6); `:206` — `running`, when the script plays (R8); `:207` — `at`, the final state with reduce motion (R9); `:229` — the turn of the scenarios
- `apps/web/src/features/home/demo/HeroDemo.module.css` — the three looks, the stacked scripts and the widths of the window
- `apps/web/public/demo/` — the clips and posters (R10, R11)
- `apps/web/src/features/home/AiStrip.tsx:12` — counts as Explore shows them; `:15` — AIs, counts and links
- `apps/web/src/features/home/Browse.tsx:27` — `BROWSE_CATEGORIES`, the counts and lists of Explore (R13, R14); `:37` — `BrowseCard`; `:65` — `Browse`
- `apps/web/src/features/find-pack/FindBox.tsx:101` — `goalHow`, the line that says how the field works (R13)
- `apps/web/src/features/home/Steps.tsx:42` — `INSTALL_ANCHOR`, the `#instalar` address (R16); `:45` — `Install` (R16); `:86` — `CheckPc` (R17); `:134` — `Connect` (R18); `:161` — `Steps` (R15)
- `apps/web/src/features/home/AskYourAi.tsx:15` — `CONNECT_COMMAND`; `:18` — `REQUESTS`, the six requests; `:48` — `AskYourAi` (R19)
- `apps/web/src/features/home/Highlights.tsx:26` — the three tabs; `:53` — tabs and keys
- `apps/web/src/features/home/Faq.tsx:17` — questions and links
- `apps/web/src/features/home/CtaBand.tsx:7` — `CtaBand` (R25)
- `apps/web/src/features/one-click/WhyManager.module.css` — the comparison table on a phone (R26)
- `apps/web/src/lib/i18n/texts/home.ts` — texts (`hero.*`, `demo.*`, `browse.*`, `steps.*`, `cta.*`, `ask.*`, `faq.*`, `home.*`)

## Tests

- `apps/web/test/home.test.tsx:74` — each scenario's pack exists and its lines (pack name, item names, counts, example PC) come from the catalog; every clip file exists (R3 to R5, R10)
- `apps/web/test/home.test.tsx:98` — scenario and AI tabs: click, arrow keys, Home and End, one panel labelled by both (R2, R7, R21)
- `apps/web/test/home.test.tsx:124` — the script types the request and then each call; the pointer on the demo stops the turn (R8)
- `apps/web/test/home.test.tsx:143` — reduce motion: the final state at once, no caret, the clip paused with a play button (R9)
- `apps/web/test/home.test.tsx:25` — the AI links and counts match Explore (R12)
- `apps/web/test/home.test.tsx:166` — each category opens Explore filtered by it, with Explore's count and most starred projects (R14); `:179` — the line that says how the field works, and a category click (R13, R14)
- `apps/web/test/home.test.tsx:191` — the three steps, the install command at `#instalar`, the PC and the connector command with `cmd /c` on Windows (R15 to R18); `:205` — without npm (R18)
- `apps/web/test/home.test.tsx:60` — "Peça direto" only with npm; `:64` — the six requests (R19)
- `apps/web/test/home.test.tsx:36` — tab contents and links (R20); `:46` — click and arrow keys (R21)
- `apps/web/test/home.test.tsx:214` — question links (R23)
- `apps/web/test/components.test.tsx:215` — hero and steps without the agent; `:221` — with the agent; `:227` — `npx` only with npm and no Pro in the steps and the closing band (R1, R16, R25)
- No test of the copy toast, the page order, the visibility and hidden-tab pauses (R8), the looks of the AIs (R6) or the widths (R26), which were checked by hand in the browser.

## Known failures

None.
