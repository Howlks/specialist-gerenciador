# In-house skills and the GEO pack

> Status: ready · Area: operations

## What it does

Howlks's own skills live in this public repository, one per folder under `skills/`, and enter the catalog as in-house items (`house`), installed by name with the pinned `skills` CLI. The first is `brand-in-ai-answers` ("Marca nas respostas das IAs"): the running agent writes about 10 buyer questions for a brand's category, answers them without and then with web search, and saves a dated report of where the brand shows up. It goes in the in-house pack "GEO: sua marca nas respostas das IAs" with geo-seo-claude. It needs no paid API or key, and nothing in it promises a result.

## Rules

R1. Each folder of `skills/` is one skill: `skills/<id>/SKILL.md`, whose front matter has `name` equal to the folder, a `description` of 40 to 1,024 characters and no `allowed-tools`, so the host asks before each tool. The rest of the folder (such as `examples/`) is copied with it.
R2. Its catalog item has `repo: "Howlks/specialist-gerenciador"`, `kind: "skill"`, `house: 1`, `need: ["node"]` and one install line, `npx -y skills@<exact version> add Howlks/specialist-gerenciador --skill <id> -a claude-code -g -y`, where `<id>` is the item id and the folder. `skills` 1.9.1 looks in `skills/` before the rest of a repository and copies only the folder of the named skill. `skilldir` is not used (it takes a whole repository as the skill) and no other repository is created.
R3. The method of `brand-in-ai-answers`: brand and category are required, site, market and competitors optional, and it never asks for a key, a password or personal data. The 10 questions are written before any answer: at least 7 unbranded, at most 3 branded, 2 in the market's language when it is not English. Pass A answers with no tools; pass B with the host's web search, or the report says "Pass B not run". Each answer records whether the brand appears, its position, a description of up to 25 words, the competitors, the sources (exact URLs, never invented) and the problems. A facts check of the home page, `robots.txt` and `/llms.txt` comes only after both passes. The report is `brand-in-ai-answers-<brand-slug>-<YYYY-MM-DD>.md`, with Setup, Headline, Questions, Answers, Facts check and What may help.
R4. Every report opens and closes with the fixed disclaimer, word for word: "Results vary by model, day and account. This is a snapshot, not a ranking, and nothing here guarantees the brand will appear in AI answers." In Portuguese: "Os resultados mudam conforme o modelo, o dia e a conta. Isto é um retrato do momento, não um ranking, e nada aqui garante que a marca vai aparecer nas respostas das IAs."
R5. Example reports live in `skills/brand-in-ai-answers/examples/<slug>-<YYYY-MM-DD>.md`, in English, with the disclaimer at the top and as the last line, and the six sections. The first one audits Specialist Agent itself on 2026-12-12; it reports the questions where the brand does not appear as plainly as the others.
R6. No promise: no sentence of the skill, of the pack or of its items (name, goal, pitch, sub, what, run, note and poderes, in Portuguese and English) speaks of a guarantee or a promise unless the same sentence negates it (`unnegatedPromises`). The skill gives no score, grade or ranking and never presents its results as what another AI product says.
R7. The pack `geo-brand-visibility` has `house: 1`, theme `design`, mods `brand-in-ai-answers` and `geo-seo-claude`, and its own cover (`site/pack-cover.md` R1). Its goal says it is a snapshot with no promise of results; the in-house item says it uses no paid API or key.
R8. `geo-seo-claude` installs with `repo` (a fresh clone, of the released commit once one exists, `core/install-plan.md` R25) and a manual step: `./install-win.sh` in Git Bash on Windows, `./install.sh` on Mac and Linux, with Python 3.10 or newer. Never the README's `curl … | bash`, which runs `main`. Its `note` says that it asks no AI anything, that `/geo update` downloads the newest version from GitHub without the catalog's check, and that `/geo prospect` keeps client data in `~/.geo-prospects`, which uninstalling does not delete.
R9. The security scan of an in-house item reads the whole repository, where `scripts/security-rules.mjs` holds the patterns it looks for as text: they give a `risco` (obfuscated code) and an `atencao` (credentials) finding. The curation review of `brand-in-ai-answers` in `data/seguranca-revisao.json` explains this and sets `atencao`, the level of every new project with few stars; an in-house item is never reviewed to `ok`.

## Files

- `skills/brand-in-ai-answers/SKILL.md` — the method and the disclaimer (R3, R4); `skills/brand-in-ai-answers/examples/specialist-agent-2026-12-12.md` — the first report (R5)
- `data/catalogo.json` — the items `brand-in-ai-answers` and `geo-seo-claude` and the pack `geo-brand-visibility` (R2, R7, R8); `data/estatisticas.json` and `data/added.json` — their stats and entry day
- `data/seguranca-revisao.json` — the review of the in-house item (R9)
- `apps/web/public/covers/geo-brand-visibility.png` — the cover (R7)
- `tests/test-house-skills.mjs:21` — `frontMatter` (R1); `:35` — `unnegatedPromises` (R6)
- `docs/CURATION.md` — "In-house skill": how to add the next one

## Tests

- `tests/test-house-skills.mjs` — every `skills/` folder names itself and has no `allowed-tools` (R1); each item of this repository is an in-house skill with the pinned install line of its own folder, and another repository, an unpinned or `latest` CLI and `'*'` are refused (R2); the method's steps and both disclaimers in the skill (R3, R4); each example is dated, in English, with the disclaimer at both ends and the six sections (R5); a promise is caught only without a negation, the Portuguese "no" is not one (R6); the pack, its items and the skill promise nothing, and the pack is in-house with its two items (R6, R7); geo-seo-claude's notes and manual steps, with no `curl | bash` (R8); the review stays at `atencao` (R9).
- The build covers the rest: the catalog check (`operations/catalog-validation.md`), the cover (`site/pack-cover.md` R2) and the entry day (`operations/catalog-added-date.md` R1).

## Known failures

- The scan of an in-house item reads the whole repository (up to 1,500 files), not only `skills/<id>/`: a finding anywhere in the repository reaches its seal, and only the R9 review explains it. No per-folder scan (`scripts/security.mjs:57`).
- `skills add` installs the default branch's HEAD, not a released commit (R25 of `core/install-plan.md` covers only `repo` and `skilldir`), and clones the whole repository, shallow, to copy one folder. The same holds for every `skills add` item.
- R6 is checked by the root test, not by the build: a new in-house pack is covered only once the test names it.
- The skill measures only the running model: asking ChatGPT, Gemini or Perplexity needs paid APIs or a sign-in. geo-seo-claude asks no AI either; it reads the site and the web.
- On Windows, `install-win.sh` installs the Python libraries with `pip install --user`, not in a separate environment as `install.sh` does; `msgWin` says so.
- Left out: `nowork-studio/notfair-plugin` (its `geo-optimizer`): the plugin brings 46 skills and registers a hosted MCP connection to notfair.co with sign-in, and the skill loads files outside its folder, so it cannot install alone. `cc-templates` is already in the catalog; its GEO template is one pick in its list.
