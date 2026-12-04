# Home page

> Status: ready · Area: site

## What it does

The site's first page. It tells what Specialist Agent is, lets the person say what they want to do right in the hero, shows which AIs the catalog works with and how to ask the AI itself, and answers the common questions.
The order, from the top: hero, "Funciona com" (Works with), the My PC and install cards, the app banner, "Peça direto para a sua IA" (Ask your AI directly), one click, ready-made packs, why trust us, catalog highlights, the terminal, the community, the questions and the support banner.

## Rules

R1. The hero has the headline, the "find your pack" field with its four ideas ([find-your-pack.md](find-your-pack.md)), the buttons (install, packs, explore) and two numbers: catalog projects and GitHub stars combined.
R2. "Funciona com" lists each `target` value of the core (`TARGETS`, in that order) that has at least one project, with its label in the page language and its count. The count is the one Explore shows for that value with no other filter, so projects under the star threshold stay out. Each one opens `/explore` filtered by it, with the URL the core writes (`toParams`).
R3. "Peça direto para a sua IA" only shows with version 3 or newer of the CLI on npm, like the terminal section. It shows the command that turns on the MCP connector in Claude Code, the same one `specialist-agent help mcp` prints: `claude mcp add --scope user specialist-agent -- npx -y specialist-agent mcp`. On Windows (the My PC system, otherwise the browser's) `cmd /c` comes before `npx`, as in the installer.
R4. Below the command, six requests to copy, each with what the connector does with it: search the catalog and packs, check the PC, show the install plan without running it, read an item's security analysis, find the skills stored in the library and preview a profile. Copying says so in a toast; when the browser blocks the clipboard, the text is selected for the person to copy.
R5. The highlights have three tabs, six projects each: most starred (one per repository), new and already popular (at or above the star threshold, newest first) and Claude Code mods (most starred). A tab with no project does not show. The link next to the title follows the tab: `/explore`, Explore sorted by newest, and Explore with the `mod` kind and new projects shown.
R6. The tabs follow the WAI-ARIA tabs pattern: only the selected tab is in the tab order, the arrow keys move between tabs (wrapping around), Home and End go to the first and the last.
R7. The community section shows only with at least one approved pack ([community.md](community.md) R8).
R8. The questions open one by one (`details`). Each answer may end with a link: a site page (`/support`, `/how-it-works`, `/explore`) or a legal page in the page language (`legalLink`).
R9. The answers never call a seal "seguro" (safe): the seal question says the checks catch common problems and guarantee nothing ([security-and-seals.md](security-and-seals.md)).

## Files

- `apps/web/src/features/home/Home.tsx:46` — order of the sections; `:58` — community only with packs
- `apps/web/src/features/home/Hero.tsx:39` — headline, field, buttons and numbers
- `apps/web/src/features/home/AiStrip.tsx:12` — counts as Explore shows them; `:15` — AIs, counts and links
- `apps/web/src/features/home/AskYourAi.tsx:20` — connector command; `:23` — the six requests; `:53` — section
- `apps/web/src/features/home/Highlights.tsx:26` — the three tabs; `:53` — tabs and keys
- `apps/web/src/features/home/Faq.tsx:17` — questions and links
- `apps/web/src/lib/i18n/texts/home.ts` — texts (`home.*`, `ask.*`, `faq.*`)

## Tests

- `apps/web/test/home.test.tsx` — the AI links and counts match Explore (R2); tab contents and links (R5); click and arrow keys (R6); the section only with npm, the command with `cmd /c` on Windows and the six requests (R3, R4); question links (R8).
- No test of the copy toast or the page order.

## Known failures

None.
