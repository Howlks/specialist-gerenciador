# Home page

> Status: ready · Area: site

## What it does

The site's first page, short like a commercial: it shows, with an example conversation, what the person gets when they connect Specialist Agent to their AI, says in four numbers what the product delivers, lets them find a pack, explains the three steps to start and answers the common questions. Each section is one idea; browsing the catalog, the highlights and the community have their own pages.
The order, from the top: hero with the example conversation, "Funciona com" (Works with), the numbers, ready-made packs with the find-your-pack field, "Como funciona em 3 passos" (How it works in 3 steps), why trust us, the questions and the closing band (R20).

## Rules

### Hero

R1. The hero has a short eyebrow, the headline, one paragraph with the number of catalog projects, two buttons and a one-line note (free, open source, nothing installs without the person's OK). The first button is "Instalar o Specialist Agent" (Install Specialist Agent), which opens the "Como instalar" window, when the agent is published and the page is not on a phone ([one-click.md](one-click.md) R11); otherwise it is "Ver packs prontos" (See ready-made packs), to `/packs`. The second is "Conectar à sua IA" (Connect to your AI), a link to step 3 (`#connect`), when version 3 or newer of the CLI is on npm; otherwise it is "Explorar o catálogo" (Explore the catalog), to `/explore`.
R2. Next to the text (under it, up to 1100 px wide) is the example conversation, labelled "Exemplo de conversa" (Example conversation). Above its window there are two tab rows: the scenario ("Site 3D", "Jogo no navegador", "Imagens com IA", "App com banco") and the AI ("Claude Code", "Cursor", "Codex").
R3. Each scenario is a real example ([example-pages.md](example-pages.md) R1) with its catalog pack: `agencia`, `jogo`, `imagem` and `app-banco`. A scenario whose example or pack is missing stops the page and its test, so a removed pack cannot leave a dead example.
R4. The window plays the script of the scenario: the person's request, typed in; one line per connector call, each with a check and a short result; the second message, which is the example's real prompt, shortened; one line per skill, MCP server or tool that really made the example, in order, with what it did (`EXAMPLES[].steps`, the same tools as the example's story, [example-pages.md](example-pages.md) R12); and the result. The calls are `search_catalog` (the pack name and its item count), `check_pc` (how an example PC runs the items), `install_plan` (the item names and "nada roda sem você confirmar", nothing runs without your OK) and `open_in_app` (the items installed after the person confirmed in the manager). The pack name, the item names and the counts come from the catalog, in the page language, never from fixed text.
R5. The `check_pc` line uses a fixed example PC (Windows, NVIDIA with 8 GB, 16 GB of RAM) and says "PC de exemplo" (Example PC); it never shows the visitor's own PC. The verdict of each item is the core's (`verdictCode`), with a Claude add-on counted as running well.
R6. The AI tab changes only the look of the window: a terminal for Claude Code, dark in both themes; an editor with the chat on the right for Cursor, whose editor part hides when the window is narrower than 620 px; and a chat page for Codex. The looks are generic shapes with the product name as text only: no logo and no copied interface. ChatGPT is not offered: the connector runs only over stdio on the computer ([../core/mcp-connector.md](../core/mcp-connector.md) R1), which the ChatGPT app does not reach.
R7. Both tab rows follow the tabs pattern of R21. The window is one tab panel, labelled by the selected scenario and the selected AI.
R8. Motion: the script plays only while at least 20% of the demo is on the screen and the browser tab is visible. Until the person picks a tab, the scenarios take turns, and the turn waits while the pointer or the keyboard focus is on the demo. Picking a scenario starts its script from the beginning and stops the turns; picking an AI keeps the point of the script.
R9. With "reduce motion" (`prefers-reduced-motion: reduce`), the window shows the final state at once, with no typing, and the clip stays stopped on its poster with a play button.
R10. The result is the recording of the example ([example-pages.md](example-pages.md) R11), muted, looping and `playsinline`. It exists in the window only from the step that makes it: it appears in place "being built" (the real poster, blurred, with a progress line and "Montando o resultado…", Building the result…), then sharpens into the playing clip, so it is never an empty box. The window has a fixed height per width (520 px, 500 px up to 1100 px, 468 px up to 560 px); the conversation scrolls inside it, follows the newest line unless the person scrolled up, and starts from the top on a new scenario, so nothing below the window moves. With reduce motion only the poster loads (`preload="none"`). A button on the clip plays or pauses it.
R11. Under the clip: the honest caption (`exampleCaption`, [example-pages.md](example-pages.md) R5); "Como foi feito" (How it was made) with the number of prompts and the date, which opens the example page at its story (`#how-it-was-made`); and "Abrir o exemplo" (Open the example). Both links carry the page language, and each name starts with the words on screen (for screen readers, "Como foi feito" adds the example's title before the count and the date).

### Works with

R12. "Funciona com" lists each `target` value of the core (`TARGETS`, in that order) that has at least one project, with its label in the page language and its count. The count is the one Explore shows for that value with no other filter, so projects under the star threshold stay out. Each one opens `/explore` filtered by it, with the URL the core writes (`toParams`).

### Numbers and packs

R13. The numbers band ("Em números", By the numbers, a heading for screen readers only) shows four big figures, each with one line under it: the catalog projects (`ITEMS`), the GitHub stars of all of them added up (`totalStars`, in the short form of the page language, like "6,6 mi"), the 8 security checks that run every day ([security-and-seals.md](security-and-seals.md)) and the ready-made packs (`PACKS`). The figures come from the catalog of the build, never from fixed text, except the 8, which the security texts also say. Four in a row, two by two up to 760 px.
R14. "Packs prontos" (Ready-made packs) starts with the "O que você quer fazer com IA?" field ([find-your-pack.md](find-your-pack.md) R20) across the whole width, with one line under it that says how it works: word matching in the browser, with no AI, and the text does not leave the computer. The field points to that line (`aria-describedby`). Under it, the first four packs of the catalog order as pack cards (`HOME_PACKS`), with no theme filter, and next to the title the "Ver todos os packs" (See all packs) link to `/packs`. The four are in one row past 1100 px and two by two below; up to 640 px they become a shelf that scrolls sideways, each card snapping to the start, so the page stays short on a phone.

### Three steps

R15. "Como funciona em 3 passos" is a numbered list of three cards of the same height, in a row past 980 px and stacked below: (1) install Specialist Agent, (2) check the PC, (3) ask the AI or click install. Each heading starts with "Passo N:" (Step N:) for screen readers.
R16. Step 1 carries `id="instalar"`: the installed manager opens `<site>/#instalar` to update by hand ([../manager/agent-self-update.md](../manager/agent-self-update.md) R13), so that address keeps its name and lands on the install command. With the agent published: the install command of the system, with its tabs and the copy button, "Ver como instalar" (See how to install) and "Abrir o gerenciador" (Open the manager), which a phone does not show ([one-click.md](one-click.md) R20). Without the agent: "Ir para Meu setup" (Go to My setup) and, with version 3 on npm, `npx specialist-agent` ([one-click.md](one-click.md) R13).
R17. Step 2: the My PC summary and, when the PC is known, how many projects that run on the computer (`app` in `env`, at or above the star threshold) run well, at the limit or do not run, as a bar with its legend. Its buttons are "Ajustar meu PC" (Adjust my PC) and, with a known PC, "Ver só o que roda" (See only what runs), to `/explore?fits=1`.
R18. Step 3 (`id="connect"`), with version 3 or newer of the CLI on npm, shows the command that turns on the MCP connector in Claude Code, the same one `specialist-agent help mcp` prints: `claude mcp add --scope user specialist-agent -- npx -y specialist-agent mcp`, with a copy button. On Windows (the My PC system, otherwise the browser's) `cmd /c` comes before `npx`, as in the installer. A note gives the connector command for Cursor, Codex and other MCP agents. Without the CLI on npm the step only says to pick a pack and click Install. The step always ends with the link to `/packs`.

### Order, the "Como funciona" page and the questions

R19. "Peça direto para a sua IA" (Ask your AI directly) is on the "Como funciona" page (`/how-it-works`), after the one-click comparison, not on the home page. It only shows with version 3 or newer of the CLI on npm, and its line says the connector command is in step 3 of the home page (R18). It has six requests to copy, each with what the connector does with it: search the catalog and packs, check the PC, show the install plan without running it, read an item's security analysis, find the skills stored in the library and preview a profile. Copying says so in a toast; when the browser blocks the clipboard, the text is selected for the person to copy.
R20. The home page has, in this order: the hero (R1 to R11), "Funciona com" (R12), the numbers (R13), the packs (R14), the three steps (R15 to R18), "Por que confiar" (Why trust us), the questions (R23, R24) and the closing band (R25). The catalog browse and the highlights are on Explore, the one-click comparison and the requests for the AI on "Como funciona" (R19), and the community showcase on `/packs` and `/community` ([community.md](community.md) R8).
R21. Tabs follow the WAI-ARIA tabs pattern: only the selected tab is in the tab order, the arrow keys move between tabs (wrapping around) and select them, Home and End go to the first and the last.
R22. The support banner ("Gostou do Specialist Agent?", Enjoying Specialist Agent?) is at the end of the "Como funciona" page, not on the home page, and shows only when support is on ([support.md](support.md) R2).
R23. The questions open one by one (`details`). Each answer may end with a link: a site page (`/support`, `/how-it-works`, `/explore`) or a legal page in the page language (`legalLink`).
R24. The answers never call a seal "seguro" (safe): the seal question says the checks catch common problems and guarantee nothing ([security-and-seals.md](security-and-seals.md)).

### Closing band and widths

R25. The page ends with a closing band before the footer: the logo cube, a headline, one line, the two hero buttons (R1) and the GitHub stars ([github-stars.md](github-stars.md)). The cube is decoration, hidden from screen readers. The still SVG logo is drawn first; the 3D cube (WebGL, the same colors, turning slowly and leaning a little toward the pointer) loads only after the first paint, when the band comes within 240 px of the screen, at an idle moment, so it never weighs on the first paint (LCP) or moves the page (CLS). It draws only while on the screen and the tab is visible, with the pixel ratio capped at 2. With reduce motion or without WebGL the still logo stays; turning reduce motion on while the page is open stops the cube and shows the still logo, and turning it off lets it turn again. If the GPU drops the WebGL context (a phone often does after the tab was in the background), the cube stops and the still logo comes back. Up to 1180 px the buttons go under the text; up to 700 px everything is one column.
R26. No section is wider than the screen at 360, 390, 768, 1024, 1440 and 1920 px, in the dark and the light theme. Grids use `minmax(0, 1fr)` or `min(100%, N)` columns, long words and commands wrap, and the only thing that scrolls sideways is the pack shelf on a phone (R14). On "Como funciona", the one-click comparison table becomes one block per row up to 640 px, with the row name on its own line.
R27. Nothing moves when the fonts arrive (CLS about 0). The headings' font, Unbounded, is about a third wider than the system fonts, so until it arrives the headings use "Unbounded Fallback": the system Arial with `size-adjust` and Unbounded's ascent and descent, measured so a heading breaks its lines where Unbounded does. Without Arial (Android) the system font stays, as before.

## Files

- `apps/web/src/features/home/Home.tsx:37` — order of the sections (R20); `:21` — `HOME_PACKS`; `:23` — `HomePacks`, the field and the four packs (R14)
- `apps/web/src/features/home/Home.module.css` — the pack row, two by two and the shelf on a phone (R14, R26)
- `apps/web/src/features/home/Numbers.tsx:9` — `homeNumbers`, the four figures from the catalog; `:18` — `Numbers` (R13)
- `apps/web/src/features/how-it-works/HowItWorks.tsx` — the requests for the AI and the support banner on "Como funciona" (R19, R22)
- `apps/web/src/features/home/Hero.tsx:15` — `StartButtons`, the buttons of the hero and the closing band (R1); `:45` — `Hero`
- `apps/web/src/features/home/demo/scenarios.ts:28` — `SCENARIOS`, each one an example and its pack (R3); `:34` — `AIS` (R6); `:43` — `EXAMPLE_PC` (R5); `:85` — `buildScript`, the lines from the catalog and the steps of the example (R4); `:117` — `timeline`
- `apps/web/src/features/home/demo/HeroDemo.tsx:32` — `Tabs` (R7, R21); `:70` — `Result`, built then playing, with the caption and the links (R10, R11); `:158` — `Transcript`, the calls and the steps (R4); `:201` — `Chrome`, the look of each AI (R6); `:281` — `running`, when the script plays (R8); `:282` — `at`, the final state with reduce motion (R9)
- `apps/web/src/features/home/demo/HeroDemo.module.css` — the three looks and the fixed height of the window (R10)
- `apps/web/src/features/examples/examples.ts` — `EXAMPLES`, the steps, the clips and `MAKING_OF_ANCHOR` (R4, R10, R11)
- `apps/web/src/features/home/AiStrip.tsx:12` — counts as Explore shows them; `:15` — AIs, counts and links
- `apps/web/src/features/find-pack/FindBox.tsx:110` — `goalHow`, the line that says how the field works (R14)
- `apps/web/src/features/home/Steps.tsx:42` — `INSTALL_ANCHOR`, the `#instalar` address (R16); `:45` — `Install` (R16); `:86` — `CheckPc` (R17); `:134` — `Connect` (R18); `:161` — `Steps` (R15)
- `apps/web/src/features/home/AskYourAi.tsx:16` — `CONNECT_COMMAND`; `:19` — `REQUESTS`, the six requests; `:49` — `AskYourAi` (R19)
- `apps/web/src/features/home/Faq.tsx:17` — questions and links
- `apps/web/src/features/home/CtaBand.tsx:10` — `CtaBand`, the cube, the buttons and the stars (R25)
- `apps/web/src/components/LogoCube.tsx:12` — `LogoCube`, the still logo first and the 3D code after the first paint (R25)
- `apps/web/src/components/cube-gl.ts:109` — `startCube`, the WebGL cube, null without WebGL (R25)
- `apps/web/src/features/one-click/WhyManager.module.css` — the comparison table on a phone (R26)
- `packages/brand/fonts/fonts.css` — "Unbounded Fallback"; `packages/brand/tokens.css:8` — `--display`, with the fallback right after Unbounded (R27)
- `apps/web/src/lib/i18n/texts/home.ts` — texts (`hero.*`, `demo.*`, `nums.*`, `steps.*`, `cta.*`, `ask.*`, `faq.*`, `home.*`)

## Tests

- `apps/web/test/home.test.tsx:75` — each scenario's example and pack exist, its lines (pack name, item names, counts, example PC) come from the catalog and its steps are the example's (R3 to R5)
- `apps/web/test/home.test.tsx:108` — scenario and AI tabs: click, arrow keys, Home and End, one panel labelled by both (R2, R7, R21)
- `apps/web/test/home.test.tsx:134` — the script types the request, each call, the second message and each step; the pointer on the demo stops the turn; the result exists only from its step and is never an empty box (R4, R8, R10)
- `apps/web/test/home.test.tsx:182` — the fixed height of the window and the scroll back to the top on a new scenario (R10)
- `apps/web/test/home.test.tsx:194` — reduce motion: the final state at once, no caret, the clip paused on its poster with a play button, the caption and both links (R9, R11)
- `apps/web/test/home.test.tsx:26` — the AI links and counts match Explore (R12)
- `apps/web/test/home.test.tsx:36` — the sections in order, with no browse, highlights, requests or community (R20); `:53` — the four figures from the catalog (R13); `:67` — the field with the line that says how it works, the first four packs and the link (R14)
- `apps/web/test/home.test.tsx:249` — the three steps, the install command at `#instalar`, the PC and the connector command with `cmd /c` on Windows (R15 to R18); `:263` — without npm (R18)
- `apps/web/test/home.test.tsx:80` — "Peça direto" only with npm; `:84` — the six requests on "Como funciona" (R19)
- `apps/web/test/home.test.tsx:272` — question links (R23)
- `apps/web/test/components.test.tsx:232` — hero and steps without the agent; `:238` — with the agent; `:244` — `npx` only with npm and no Pro in the steps and the closing band (R1, R16, R25)
- `apps/web/test/home.test.tsx:284` — the logo cube: the still logo first, the 3D code only near the screen, never with reduce motion, the still logo without WebGL; `:324` — the heading, the buttons and the stars of the closing band (R25)
- `apps/web/test/logo-cube.test.tsx` — the cube stops and the still logo shows when reduce motion is turned on, turns again when it is off, starts late when reduce motion was on at first, and the still logo comes back for good when the WebGL context is lost (R25)
- `apps/web/test/home.test.tsx:333` — the headings' fallback font: in `--display` right after Unbounded, Arial with the size and metric overrides (R27)
- No test of the copy toast, the support banner on "Como funciona" (R22), the visibility and hidden-tab pauses (R8), the looks of the AIs (R6), the widths and the pack shelf (R14, R26) or the line breaks of the fallback font (R27), which were checked by hand in the browser.

## Known failures

None.
