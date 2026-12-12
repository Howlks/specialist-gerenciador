# Create a skill: the site page

> Status: ready · Area: site

## What it does

`/create-skill` is slice 5 of `core/create-skill.md`: the questions of `specialist-agent skill create` as a form, a live preview of the `SKILL.md` built in the browser by the core's own functions, the format check, a download of the file, where to put it in each AI and the steps to the catalog with the "Suggest a project" form already filled in. Nothing typed leaves the page.

## Rules

R1. The page asks the questions of `core/create-skill.md` R1, each field with its label: name, description, steps and examples (one per line; blank lines are dropped) and "Só eu chamo esta skill" (`manual`). Texts `cs.*`, pt and en with the same keys.
R2. On every change it runs `checkAnswers` and, with no error, `buildSkill` from `@specialist-agent/core/skill-text`, the module the terminal and the manager use through `node/skill-draft.ts`: one template, no copy (`operations/method-gates.md` R6). The preview shows that text with control and direction characters as `?` (`shownText`); without it, a note that the preview comes once the answers pass.
R3. An answer error shows under its field once the field was typed in (`aria-invalid`, `aria-describedby`), with the limit of core R1 as `{n}`. The line below the preview (`role="status"`) says "Respostas: ok" or how many to fix; the preview has `role="region"` and its label.
R4. The browser does not run the security read (core R5, a Node module): the page says so and points to `specialist-agent skill validate <name>` or the app's Criar screen before use. It never says "seguro".
R5. With a valid text without a text direction character (one would go into the file as typed while the preview shows `?`: the page says to remove it and offers no download or form link), "Baixar SKILL.md" is a link with `download="SKILL.md"` and a `data:text/markdown` address of that text: no request, no storage. "Onde pôr" says to make a `<name>` folder and where each AI reads skills (Claude Code `~/.claude/skills` or `.claude/skills`, Cursor `~/.cursor/skills` or `.cursor/skills`, Codex `~/.agents/skills` or `.agents/skills`) and that the AI sees the skill in a new conversation.
R6. "Pôr no catálogo" lists `PUBLISH_STEPS` in order (core R17) and, with a valid text, a link that opens `suggestProjectUrl(comunidade.repositorio, answers)` in a new tab (`noopener noreferrer`), with the note that nothing is sent from the page; then the terminal's `skill publish <name>`.
R7. The page is in the `(site)` group, with its canonical and alternates (`site/seo.md` R6), in the sitemap (`SITE_ROUTES`, R8 there), with the tab title "Criar uma skill" / "Create a skill" and a link in the footer's Product column. It is not in `llms.txt` (R19 there lists its own pages).

## Files

- `apps/web/src/features/create-skill/CreateSkillPage.tsx:43` — `CreateSkillPage`: the answers and the core's text (R1, R2), `field` with its error (`:57`, R3), `LIMIT` (`:29`), the format line, the security note, the download (R4, R5), the steps and the form link (R6); `CreateSkill.module.css` — its layout
- `apps/web/src/app/(site)/create-skill/page.tsx` — the route and its metadata (R7)
- `apps/web/src/lib/seo.ts:14` — `CREATE_SKILL_ROUTE`, in `SITE_ROUTES` (`:11`); `apps/web/src/features/layout/PageTitle.tsx:27` — the tab title; `apps/web/src/features/layout/Footer.tsx:45` — the footer link (R7)
- `apps/web/src/lib/i18n/texts/create-skill.ts` — the `cs.*` texts (R1)
- `packages/core/src/skill-text.ts` — `checkAnswers`, `buildSkill`, `shownText`, `PUBLISH_STEPS` and `suggestProjectUrl` (`core/create-skill.md` R17)

## Tests

- `apps/web/test/create-skill.test.tsx` — R2: the preview is the core's `buildSkill` to the character, blank lines dropped, `manual`; R5: the download's name and its address decoded back to the same text; R3: no field marked before typing, the status counting, a bad name with `aria-invalid` and `aria-describedby`, the description's limit; R5: U+202E as `?`, no download and no form link, the reason; the install lines; R4: the note and the `skill validate` command, no "seguro"; R6: the steps, the form link in a new tab parsed with `new URL` (host, path, template, title, `motivo`), the note that nothing is sent, the `skill publish` command; no `fetch`; R7: the title, `SITE_ROUTES`, the sitemap and the footer link.
- `apps/web/test/routes.test.ts` — the route in the `(site)` group; `apps/web/test/seo.test.ts` — its canonical and alternates; `apps/web/test/texts.test.ts` — every `cs.*` key in both languages.

## Known failures

- The check is core R1 on the answers, not R4's reader on the text: `parseFrontmatter` is not in the browser entry of `specialist-context`. The text `buildSkill` makes passes R4 (`packages/core/test/skill-draft.test.ts`).
- No security read in the browser (R4): a hidden instruction in plain words downloads as typed; `skill validate` and the app read it before use.
- The download is the `SKILL.md` only, not a zip of the folder: the folder has nothing else.
- The site's visit stats (`site/seo.md` R13, no cookie) count the page visit; nothing typed goes into them.
- The manager screen's `shown` (`manager/create-skill-screen.md`) still has its own copy of the `?` set; the terminal and this page use `shownText`.
