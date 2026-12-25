# Profiles and context screen

> Status: ready · Area: manager

## What it does

The "Perfis" screen ("Profiles") shows how much each AI on this computer loads in every conversation, lets the user build and edit profiles (which items stay enabled, which stay stashed) and apply a profile or go back to the previous state, always after the user confirms in the window. It is switching from "vídeo" to "web" without opening the terminal. The rules, the files and the calculations are the `specialist-context` library's, through `packages/core`; the agent chooses the fields the window receives and runs each change as a queue job.

## Rules

**See the cost**
R1. `View` has `profiles`, after Packs in the sidebar. The screen has one tab per AI on the computer (the controller's `present()`, in the order of `AIS`). With none, it shows only the empty state.
R2. `profiles()` (without the key) returns everything the screen shows in one read: per AI, the `total`, the limit (`budget`), the library (items and tokens), the active profile, the advice and the items; the profiles; and `error` (R14). The controller uses the agent's `home` and `env`, no open project and the loaded catalog. It only reads: the snapshot of the files stays the same. An item comes out only with `id`, `name`, `kind`, `tokens`, `enabled`, `manageable`, `estimated`, `stored`, `pinned`, `hooks`, `reason` and, for a measured connector, `tools` (name, tokens, on) and `namesOnly`: never a path, a lever, instructions, nor a connector's description (it may have a secret in an argument). The library's texts come in the language of the window. An AI that cannot be read is left out and the others stay.
R3. The tab shows the always-on total, what is in the library, the active profile and the items table, the heaviest first, with each one's state. The first 12 items show, and "Mostrar tudo" ("Show all") opens the rest. An estimate carries `~`.
R4. The advice (up to 8 per AI) is text, with the terminal command to copy. No button on this screen stashes a single item: Installed has the switch for that.
R5. The limit is a field per tab. `budgetSave(ai, tokens)` (with the key) writes `budget.<ai>` in `profiles.json` with an integer greater than 0; `null` removes it; any other value is an argument error. Over the limit, the tab says by how much. The file's other keys stay as they were.

**Build and edit**
R6. Each profile carries id, name, description, origin (`default`, `changed` or `yours`), the AIs where it is active and, per AI, how many items would stay enabled and the savings (`profilePlan`, without writing).
R7. Create: the id matches `^[a-z0-9][a-z0-9-]{0,31}$`, is suggested from the name, is unique and is not one of the library's reserved words. Name of 1 to 40 characters, description of 1 to 280, up to 60 words and 20 categories of 1 to 24 characters with no space. Outside this the Save button stays disabled and `profileSave` refuses the argument.
R8. For each manageable item of the tab's AI, the editor has three choices: "pelo perfil" (by the profile), "sempre ligado" (the name in `include`) and "sempre guardado" (the name in `exclude`). Choosing removes the name from the other list. A pinned item or a plugin with hooks stays enabled and has no choice (`core/controller-profiles.md` R9).
R9. The effect of the draft comes from `profilePreview(draft, ai)` (without the key, without writing): what turns on, what is stashed, the savings, the remaining total and whether it goes over the limit.
R10. `profileSave(draft, isNew)` (with the key) writes `profiles.<id>` in `profiles.json`: all the fields of a profile of the user's own; of a default one, only the fields that differ from it (`core/controller-profiles.md` R4). It keeps `pinned`, `budget` and any other key; the profile's `tools` stay as they are when the draft does not send them. A new profile with a taken id is refused (`exists`).
R11. `profileDelete(id)` (with the key, after a modal) removes the entry. The user's own profile disappears; a changed default goes back to the default; an untouched default is refused (`default`), and so is a profile active in some AI (`active`).
R12. `profilePin(name, on)` (with the key) keeps an item enabled in every profile: the "Sempre ligado" switch of the items table.
R13. A measured connector that the profile may keep has a list of its tools in the editor, each with what it weighs, to say which ones stay (`tools`, `core/per-tool-profile.md` R1). Every one marked is the same as no choice; none marked does not save, and the text points to "sempre guardado", which drops the choice. A chosen name the measurement does not have stays in the list. A connector not measured points to the terminal's `context --measure`, and an AI with no filter says so. The preview and the confirmation of R15 show, per connector, how many tools stay, which ones turn off, and why one stays whole.
R14. With `profiles.json` present and unreadable (it does not read as an object), the four writes answer `unreadable` with the path and the file stays the same, byte for byte. The screen names the file and locks the changes; applying a default profile still works.

**Apply and go back**
R15. "Aplicar" ("Apply") opens a modal with the AI, the savings and the remaining total, what turns on, what is stashed, what the pin keeps, the security seals of what turns on, the files that change, and the new-session warning. The confirm button is only enabled after the plan loads; cancel changes nothing.
R16. `profileApply(id, ai, { enable, store, tools })` (with the key; the ids and the connector tools are the ones the modal showed) creates a `profile` job in the queue and returns it. The step computes the plan again: if the ids or the tools differ from the confirmed ones, it fails with "Não mudei nada" in the log and nothing changes. Otherwise it applies, writes to the log what it enabled, what it stashed and the savings, and fails if any item failed.
R17. "Voltar ao estado de antes" ("Back to how it was") shows only with an active profile in the AI. Its modal and `profileRestore(ai, { enable, store, tools })` follow R15 and R16, with a `restore` job. With no active profile there is no job.
R18. When the job ends the agent scans again and the screen reads `profiles()` again.
R19. Without the key, `profileSave`, `profileDelete`, `profilePin`, `budgetSave`, `profileApply` and `profileRestore` answer 403 `confirm`, nothing changes and no pending request is kept. The window handles the 403 as in `manager/window-confirmation.md` R17.
R20. The texts come in Portuguese and English. Demo mode has the screen with sample data and the same confirmations, with no agent.

## Files

- `apps/manager/src/agent/profiles.ts` — `createProfiles`: the reads, the writes and the job steps; `readDraft`, `readIds` (R2, R5 to R17)
- `apps/manager/src/agent/rpc.ts` — the calls and the key (R19); `apps/manager/src/shared/types.ts` — `ProfilesView`, `ProfileChange`, `ProfileDraft`
- `apps/manager/src/interface/src/features/profiles/ProfilesScreen.tsx` — tabs, tiles, limit, advice, profiles and items; `apps/manager/src/interface/src/features/profiles/ProfileEditor.tsx` — the editor; `apps/manager/src/interface/src/features/profiles/ToolChoice.tsx` — the tools of a connector (R13); `apps/manager/src/interface/src/features/profiles/ProfileModal.tsx` — the confirmations
- `apps/manager/src/interface/src/state/actions.ts` — `loadProfiles`, `askProfile`, `confirmProfile`, `saveProfile`, `deleteProfile`, `pinItem`, `saveBudget`
- `apps/manager/src/interface/src/api/demo/profiles.ts` — demo mode; `apps/manager/src/interface/src/i18n/pt/profiles.ts` and `apps/manager/src/interface/src/i18n/en/profiles.ts` — texts (R20)

## Tests

- **Agent (R2, R5 to R17, R19):** `apps/manager/tests/agent/profiles.test.ts` — over a fake home: no path, command or secret in the read and nothing written by it; what a save keeps; delete in each case; pin and limit; an unreadable `profiles.json` stays the same; apply and go back leave the files as they were, with the router and its connector, which stay; something installed between the modal and the job changes nothing; 403 without the key.
- **Screen (R1, R3, R5, R7 to R9, R11, R12, R14, R15, R17, R20):** `apps/manager/tests/interface/profiles.test.tsx` — tabs, apply, cancel and go back, a new profile from the name to the delete, the tools of a connector, refused ids, the limit and the pin, the locked state, in Portuguese and English.

## Known failures

- The plugin token count differs between screens: both use the library's estimate, but Installed changes to the answer of `claude plugin details` once the drawer reads it.
- In demo mode the names and descriptions of the ready profiles follow the browser's language, not the one picked in Settings: the library reads its language from the environment, which a browser does not have. With the agent they follow the window (R2).
- suspected: the terminal and the agent write the library's manifest without a lock, and two `profile` runs at the same time can lose the state from before.
- Outside this spec: the terminal and the connector asking the window to apply a profile (`core/profile-requests.md`); measuring a connector from the window (it runs a process); exporting and importing a profile from the screen (`core/shared-profiles.md`); the cost of the open project (the window has no project); applying in every AI at once.
