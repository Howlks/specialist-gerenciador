# System tips

> Status: ready · Area: manager

## What it does

The window looks at what is installed in Claude Code and says, with the reason, where the AI can be made lighter or less confused: an enabled item with no use, two items that do the same thing, a global plugin that only one project uses, a high-cost item and an item that does not run on this PC. Each tip carries an action. An action that changes the computer only runs after confirmation in the window. The first tips are on Installed, and all of them on the "Dicas" ("Tips") screen.

## Rules

**Computation**
R1. `systemTips(input)` (`packages/core/src/system-tips.ts`, no `node:*`) is a pure function: it does not read the disk and uses no network or clock (the date comes in `input.today`). It returns a list of `{ id, type, keys, target, reason, saves, action }`. `type` is `cannot-run`, `duplicate`, `unused`, `heavy` or `scope`. `target` is the entry the action changes. `id` is `<type>:` plus the `keys` in alphabetical order, separated by `|`.
R2. An entry goes into one tip only. The priority is the order of R1. An entry that already went into a higher-priority tip leaves the others; a `duplicate` pair with one of the two already used does not go in.
R3. The list goes from the highest `saves` (tokens per conversation) to the lowest; on a tie, by the priority of R2 and then by `id`.
R4. `unused`: an enabled entry that `idleEligible` accepts (`manager/usage.md` R11), with 0 uses in 30 days, `tokens` of 100 or more, history read (`usage[30].files` greater than 0) and no `installedAt` within the last 14 days. The reason carries the last use, if any. Action `disable`.
R5. `heavy`: an enabled entry with `can.toggle`, `tokens` of 1,000 or more, no `installedAt` in the last 14 days and 4 uses or fewer in 30 days. With no history read only the `tokens` count, and the text says so. With history read, an entry that gives no usage (a mod plugin) is left out: nobody can say it is little used. Action `disable`.
R6. `duplicate`: two enabled entries, each with `can.toggle`, where (a) the catalog item of one lists the other's in `equivalents` (R18), or (b) both have the same `itemId` with a different `source` among `plugin`, `skill`, `agent` and `mcp`. Two plugins of the same item (`installed-screen.md` R17) do not count. The tip proposes disabling the one with fewer uses in 30 days (no data counts as 0); on a tie, the one with more `tokens`; then, the one with the greater `key`. The reason names the other one and why (`equivalent` or `same-item`).
R7. `scope`: a plugin with `scope` `user`, enabled, with 5 or more uses in 90 days, all in a single project folder, when 3 or more folders had some use in those 90 days. The reason carries the folder and the uses. Action `copy-command`.
R8. `cannot-run`: an entry with an `itemId` whose PC verdict is `no` (`core/hardware-and-verdict.md` R8, R10 and R13), with the PC read. `none`, `slow` and `addon` produce no tip. The text brings the verdict's. An enabled plugin, skill, agent or connector: action `disable`. Another folder or program with `can.remove`: action `remove`. A disabled entry produces no tip.

**Data**
R9. The agent fills `Entry.tokens` of a Claude Code plugin (user scope), loose skill, agent and connector with the `cost` of the item in the library's inventory, read with the measurements of `specialist-agent context --measure` and with no project open, matching by type and name (`manager/scan-installed.md` R12). A connector without a measurement, or a plugin with one, carries `tokensEstimated: true`. With no matched item `tokens` stays absent and the entry does not go into R4 or R5.
R10. `UsageTotals` carries `folders` (how many project folders had some use in the period), `perFolder` (usage key, then folder, then uses) and `folderNames` (the last part of the project's real path, when the history has its `cwd`). The folder is the first level under `projects`, as Claude Code writes it; `usageOf` adds up the entry's keys. The screen shows the real name, or the folder without it. No full path leaves the agent.
R11. Each tip uses the usage of its period: 30 days in R4, R5 and R6, 90 in R7.

**Screen and actions**
R12. Installed shows, below the list, the first 3 tips not dismissed: the item (opens its drawer), the reason, what it frees (`~n tokens`), the action button and "Dispensar" ("Dismiss"), with "Ver todas (n)" ("See all (n)"). With no tip, the block does not show.
R13. The "Dicas" screen (`tips`, in the menu after Usage, with the count) lists all of them in the order of R3, shows the sum of what they free (an entry counts once) and has "Mostrar dispensadas" ("Show dismissed"), which empties `dismissedTips`. Opening it reads the usage and the PC, if they were not read. While the history is read it says so; with no history, it says that only the tips that do not depend on usage are there.
R14. `disable` and `remove` open the confirmation modal with the item, the reason and what happens (disable: it can be enabled again in Installed, and the cache warning of `manager/cache-cost-warning.md`; remove: the text of the removal modal). Only the confirm button calls the agent. Cancel, close and Esc do not. On confirmation, a busy, missing or already disabled entry is skipped. The agent follows `manager/window-confirmation.md` R1 and R2: without the window key, nothing runs.
R15. `copy-command` copies `claude plugin install <id> --scope project`, which the tip shows, and shows the copied toast: no modal, nothing written and nothing run. The reason says to run it inside the project and to remove the global plugin afterwards, from the drawer.
R16. `dismissedTips` goes into the settings (`manager/settings.md` R1 and R3): a list of up to 200 strings of 1 to 200 characters. "Dispensar" appends the `id`, and a full list drops the oldest; the tip disappears from both screens. A tip with another set of `keys` has another `id` and shows up.
R17. After an action, the next scan (`manager/scan-installed.md` R15) recomputes the tips, and the solved one disappears.

**Catalog**
R18. The catalog item has `equivalents`, an optional list of ids of other items that do the same thing (`core/catalog-format.md` R4). The build and the core refuse an empty list, a repeated id, the item's own id and an id outside the catalog. The field passes whole to the public catalog. A pair goes in only when the descriptions of both items say the same job for the same user; in doubt, it stays out, and so do two collections whose user may have picked different parts. One direction is enough (R6). A pair of items that the manager cannot turn off (programs, apps) gives no tip.

**Limits**
R19. The computation runs in the window, with no network request and without sending anything: usage stays on the computer (`manager/usage.md`). The texts exist in Portuguese and English, with the same keys. The other AIs' entries never enter: they have no usage, and their weight is in "Peso por IA" (`manager/manage-cursor-and-codex.md` R19).

## Files

- `packages/core/src/system-tips.ts` — `systemTips`, `TIP_LIMITS`, `tipsSavings`, `projectScopeCommand`, `validDismissedTips` (R1 to R8, R13, R15, R16)
- `apps/manager/src/agent/usage.ts` — `totals` (R10); `apps/manager/src/agent/claude.ts` — `costs`; `apps/manager/src/agent/scanner.ts` — `tokens` and `tokensEstimated` (R9); `apps/manager/src/agent/store.ts` — `dismissedTips` (R16)
- `apps/manager/src/interface/src/state/system-tips.ts` — `tipsFor` and `useSystemTips` (R4 to R11); `apps/manager/src/interface/src/state/actions.ts` — `askTip`, `confirmTip`, `copyTip`, `dismissTip` (R14 to R16)
- `apps/manager/src/interface/src/features/tips/` — `InstalledTips` (R12), `TipsScreen` (R13), `TipModal` (R14), `parts` (one tip); `apps/manager/src/interface/src/i18n/pt/system-tips.ts` and `en/system-tips.ts` — texts (R19)
- `packages/core/src/catalog.ts` — `equivalentsProblems`, used by `scripts/validate.mjs` (R18)

## Tests

- **Computation (R1 to R8):** `packages/core/test/system-tips.test.ts` — the limits of each tip, one tip per entry and the priority, the order, the three choices of `duplicate`, and the sum.
- **Data (R9, R10):** `apps/manager/tests/agent/scan-on-library.test.ts` — the tokens equal to the library's cost, with and without a measurement. `apps/manager/tests/agent/usage-and-transcripts.test.ts` — uses by folder, and the real name.
- **Screens and actions (R12 to R17):** `apps/manager/tests/interface/system-tips.test.tsx`. **Setting (R16):** `apps/manager/tests/agent/account-start.test.ts`.
- **Catalog (R18):** `apps/web/test/data.test.ts` — the lists refused, and a valid one in the public catalog.

## Known failures

- Loose skills, connectors and agent files of the user have no `installedAt`: R4 and R5 do not protect a freshly installed one.
- The same `plugin:<id>` key serves two installs of the same plugin in different scopes. Without the `claude` command only the user records are listed, so the mix-up is left only with the command (`claude plugin list --json`). suspected: R7 and the Installed list mix up the two.
- suspected: `claude plugin install --scope project` is the command of R15; it was not run against a real Claude Code. The tip only copies it.
- Outside this spec: the same tips in the terminal (`specialist-agent context`) and in the MCP connector; the other AIs; the scope of a loose skill or a connector; a project plugin installed in 3 or more projects; "Desativar todos" per tip type; community tips (`operations/community-tips.md`).
