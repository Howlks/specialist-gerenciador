# Context budget

> Status: ready · Area: core

## What it does

It gives each AI a ceiling for what loads in every conversation, says how much is in use and, above the ceiling, what to stash to fit. The connector's `context_status` shows it and only reads.

## Rules

R1. The ceiling is in always-on tokens, per AI. The `budget` of the open project's `specialist.json` (`more-ais-and-manifest.md` R7) beats the one in `profiles.json`, AI by AI, and both beat the default: 10,000 for Claude Code, Cursor and Codex, which is 5% of a 200,000-token window. A value that is not an integer above 0, and a file that is missing or broken, count as absent. An AI outside the table has no default: without a value of its own, `budget` is `null`.
R2. `context_status` answers for the AI of the MCP client: `ai`, `total` (what loads now), `budget` (`tokens` and `source`: `project`, `profiles` or `default`), `profile`, `beforeProfile` (the total before the active profile, or `null`), `items`, `more`, `library` (how many items and how many tokens), `usageDays`, `proposal`, `toolSearch` and `notice`. The numbers are the inventory's estimates (`controller-cost-measurement.md`).
R3. `items` has at most 25 entries, in the inventory's order, only the ones that weigh something: `id`, `name`, `kind`, `tokens` (now), `cost` (when on), `enabled` and `inLibrary`. `more` is how many are left out: the answer itself weighs on the conversation.
R4. `proposal` exists only with a total above the ceiling and something that can go. It has `items` (`id`, `name`, `kind`, `tokens`, `uses`), `tokens`, `totalAfter`, `fits`, `command` (`specialist-agent library store <ids> --ai <ai>`) and `undo` (the same with `library return`). The order is the least used in 30 days first, then the heaviest, then the id, and it stops at the item that reaches the ceiling. `fits` is `false` when everything that can go is in the list and the total is still above.
R5. Never in the proposal: a pinned item, one with hooks, one the controller does not manage, one already stored or off, a connector whose tools load only by name (stashing it saves next to nothing), one the team policy requires (`team-policy.md` R15) and an id with a character outside `advisor.md` R5.
R6. The usage is the index the manager keeps in `~/.specialist-agent/usage.json` (`manager/usage.md` R5), read and never written here, and only for Claude Code: the other AIs keep no such history. An index of another version, one that cannot be read or one older than 7 days does not count. Without usage, `usageDays` and each `uses` are `null`, the order is by weight, and `notice` tells the AI to ask which items the user needs.
R7. With tool search off in Claude Code, `toolSearch` has the tip to turn it on (`controller-cost-measurement.md` R16). Nothing here writes that setting.
R8. An unknown client (`mcp-connector.md` R12) or a policy file that is not valid is an `error`. The tool uses no network and does not change the disk: the user runs `command`. Applying a profile and going back, with their question, are `profile-requests.md` R3 and R4.

## Files

- `packages/core/src/node/context-budget.ts` — `budgetOf` (R1), `contextStatus` (R2, R3, R7), `propose` (R4, R5), `recentUses` (R6)
- `packages/core/src/usage-index.ts` — the format of the usage index, shared with the manager, and `usesOfItem` (R6)
- `packages/cli/src/mcp/budget-tools.ts` — `context_status` and its `notice` (R2, R8)

## Tests

- `packages/core/test/context-budget.test.ts` — the three sources of the ceiling and invalid values (R1); the order, where it stops, the weight-only order, connectors by name, the policy (R4 to R7); the usage index (R6)
- `packages/cli/test/controller.test.ts` — "context_status": the numbers, a fake home that stays the same, commands that do what they say, unknown client (R2, R4, R8)

## Known failures

- The numbers are estimates, about 4 characters per token, and a connector that was not measured counts an average. The Specialist Agent's own connector counts that average too, not its real weight.
- The usage only exists where the manager is installed and was opened in the last 7 days.
- `specialist-context` sets the ceiling of `profiles.json` (`setBudget`), but no command of this program writes it: the user edits the file.
