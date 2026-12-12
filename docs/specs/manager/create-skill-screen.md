# Create a skill: the manager screen

> Status: ready · Area: manager

## What it does

The "Criar" (Create) screen is slice 3 of `core/create-skill.md`: the questions of `specialist-agent skill create` as a form, a live preview of the `SKILL.md` with the format check and the security read, one checkbox per AI on this computer and "Criar skill". Every check and every write runs in the local agent through the same core functions as the terminal; the window only calls the agent.

## Rules

R1. The manager has a "Criar" screen, the `create` view, between "Packs" and "Uso" in the menu. It asks the questions of `core/create-skill.md` R1 as a form, each field with its label: name, description, steps and examples (one per line; blank lines are dropped), and "Só eu chamo esta skill" (`manual`). Below the form it shows the targets and "Criar skill"; beside it, the preview. Texts `criar.*`, pt and en with the same keys.
R2. `skillPreview(answers, to)` is an agent call that needs no window key and writes nothing: `prepareSkill` (`core/create-skill.md` R6) and `skillTargets` (R12 there) over the agent's home folder and environment, never a copy. It returns the draft (text, answer errors by field, format result, level and findings, tokens, `blocked`), `present` (the AIs on this computer, in `AIS` order) and `files` (the `SKILL.md` each chosen folder would get, `~` under the home folder). The window asks again 300 ms after the last change, and only the newest answer counts. An answer error shows under its field (`aria-invalid`, `aria-describedby`) once the field was typed in; each finding shows its level, line, the `sega.<id>` sentence and the excerpt; "Lido por padrões neste computador; não é veredito." is shown, never "seguro". Control and text direction characters show as `?`.
R3. The targets are one checkbox per AI in `present` (each AI's user skills folder), Claude Code checked when present. `to` is `{ ais }`, AI names only: the window never sends a path. With no AI present, the screen says so and cannot save.
R4. `skillCreate(answers, to)` needs the window key: without it, the call answers 403 `confirm`, stores no request and writes nothing (`window-confirmation.md` R2, R3). It calls `saveSkillTo` with the destinations of the chosen AIs: all or none, never replacing, the draft prepared again (`core/create-skill.md` R12). It returns `{ ok: true, files }` or `{ ok: false, error, paths }`, with `error` one of R12's codes, `no-target` (no AI chosen) or `absent` (a chosen AI is not on this computer), and paths with `~`. An answer of the wrong shape (`parseAnswers`, R13 there) or a `to` other than `{ ais }` with known AI names, each once, is refused with 400 `argument` on both calls, with or without the key. "Criar skill" stays off until the preview of the current answers has arrived, and while the draft is `blocked`, no AI is chosen or a save runs; the reason shows next to it (`aria-describedby`, `role="status"`). The result is announced and takes the focus (`role="status"`, or `role="alert"` for a failure): each new file and "A IA vê a skill numa conversa nova.", or what stopped it; a call that did not answer says to check the folder before trying again.
R5. In the demo, the preview is a sample template in the demo: it only marks a missing name, a description under 20 characters and no step, runs no format check or security read (level `ok`, no finding), and shows Claude Code and Cursor as present. "Criar skill" answers with the paths it would write, writing nothing.

## Files

- `apps/manager/src/agent/skill-create.ts:27` — `createSkillMaker`: `destinations` (`:32`, R3), `preview` (`:41`, R2), `create` (`:49`, R4); `:13` — `readSkillAnswers` and `:19` — `readSkillTo`, the argument shapes (R4)
- `apps/manager/src/agent/rpc.ts:445` — the `skillPreview` and `skillCreate` calls, the save through `inWindow`; `:93` — the 400 on a wrong shape
- `apps/manager/src/shared/api.ts:125` — the two calls; `apps/manager/src/shared/types.ts:391` — `SkillAnswers`; `:400` — `SkillTo`; `:405` — `SkillPreview`; `:418` — `SkillCreateResult`
- `apps/manager/src/interface/src/features/create/CreateScreen.tsx:88` — `CreateBody`: the form (`TextField`, `:26`), the preview after 300 ms (`:110`), the reason and `ready` (`:143`) and the save; `:51` — `Checks`; `:19` — `shown`; `Create.module.css` — its layout
- `apps/manager/src/interface/src/features/shell/Sidebar.tsx:16`, `views.ts:19` and `apps/manager/src/interface/src/state/store.ts:39` — the menu item and the `create` view (R1); texts in `apps/manager/src/interface/src/i18n/pt/screens.ts:370` and `apps/manager/src/interface/src/i18n/en/screens.ts:367`
- `apps/manager/src/interface/src/api/demo/skill.ts:7` — the demo's sample preview and save (R5)

## Tests

- `apps/manager/tests/agent/create-skill.test.ts` — temporary homes, `env` empty: R2: no key, nothing written, the AIs present and the files with `~`; an error by field; an injection blocks with `injecao`; R4: wrong shapes are `ArgumentError`, also without the key; no key writes nothing and stores no request; written in two AIs creating the skills folders; one name taken writes in none and keeps the file; blocked, `no-target` and `absent` write nothing; through the real server: another origin 403, the cookie previews (200) but a save without a valid key is 403 `confirm`, a wrong shape 400 `argument`.
- `apps/manager/tests/interface/create-skill.test.tsx` — R1 to R4: the labels, the answers sent (blank lines dropped), Claude Code checked, `to` with AI names only, the save announced; a blocked draft: the button off with the reason described, the finding sentence with its line, U+202E shown as `?`, no "seguro"; a field error with `aria-invalid` and `aria-describedby`; `exists` as a focused alert; no AI present; only Cursor present starts unchecked with the reason; only the newest preview counts and the button waits for it; R5: the demo's sample, its marks and its paths; English and every `criar.*` text in both languages. `apps/manager/tests/interface/app.test.tsx` — the menu opens "Criar uma skill".

## Known failures

- The screen writes only into each AI's user skills folder: a project folder or any other folder is the terminal's until slice 4 of `core/create-skill.md`.
- The preview does not say that a name is taken; the save says so (`exists`) and replaces nothing.
- The demo's preview is a sample template, not the core's text or checks (R5).
- `SkillPreview` in `shared/types.ts` is written by hand from the core's `SkillDraft` (the window cannot import a Node module), and the `?` character set of `shown` repeats the terminal's.
