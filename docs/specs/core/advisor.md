# Advisor in the conversation

> Status: ready · Area: core

## What it does

For a task the user describes, or without one for the open project, the connector's `recommend` tool says what to turn on from the library, what to stash and what to install from the catalog, each with the reason and its weight in tokens. It only suggests: the AI explains and asks, and the user runs the command or confirms in the manager. The context ceiling is in `context-budget.md` and the question in the terminal in `profile-requests.md`.

## Rules

R1. `recommend` takes `task`. It reads the inventory of the client's AI and the loaded catalog; it makes no network request, does not write to disk and does not call the manager. With an unknown client (`core/mcp-connector.md` R12), it returns `error`, and also with a policy file that is not valid.
R2. It returns `profile` (id and name, or `null`), `tokensNow` (what loads in every conversation now), `turnOn`, `stash`, `install` and `notice`. The profile is the one `find_skills` suggests (at least 2 points, in `specialist-context`).
R3. `turnOn` and `stash` are the plan of that profile for the client's AI, without changing it, or `null` with nothing in them. Each has `items` (`id`, `name`, `kind`, `reason`, `tokens`), heaviest first and at most 10; `more`, how many are left out; `tokens`, the sum of the listed ones; `command`, the exact `specialist-agent library return` or `store` line with `--ai`; and `undo`, the line that takes it back. Without a profile, both are `null`.
R4. `stash` never has a pinned item, a plugin with hooks (`core/controller-profiles.md` R9), an item the task itself finds, a connector whose tools load only by name (stashing it saves next to nothing) or an item the team policy requires; `turnOn` never has one it refuses.
R5. An id with a character outside letters, digits and `_:@.#/+-`, or that starts with a sign (`--all`), never goes into a command: it only counts in `more`.
R6. `install` has at most 5 catalog items with `id`, `name`, `kind`, `insideAi`, `reason`, `tokens` (the build's estimate, or `null`), `security` and `securityLabel`. They are the items `search_catalog` answers for the same words (`searchRequest`, `core/mcp-connector.md` R22), so the two tools never contradict each other, with `name` in the language of the connector; the profile does not change them. Never in the list: an item already installed, blocked, with the `risk` level or of advanced use, a rule (`rules-in-catalog.md` R2), one with no install for this system and AI, one the team policy refuses (`team-policy.md` R16), and a plugin, mod, skill, agent or connector that does not work in this AI (the "works with" filter). A private catalog item is in it only when the connector shows them, with `private: true` (`private-catalog.md` R15). A program that runs next to the AI can be in it, with `insideAi: false`.
R7. The order is the search's. The reason cites the words of the task found in the item and the first pack of the same answer that has it.
R8. `notice` tells the AI that nothing changed, to ask first, and what comes after a yes: the user runs `command`, or the AI explains the item with `get_item` and uses `open_in_app` (Claude Code) or gives the `install <ids> --ai <id>` line (any other AI). `reason` and `notice` are in English, like the other tips (`core/mcp-connector.md` R11).
R9. With an empty `task`, only the `package.json` of the open project counts: each name in `dependencies` and `devDependencies` is worth one for every profile with one of its words in `keywords`, and the highest count picks the profile. `project` returns the `dependencies` that matched and the `tie`. With a tie, no match, or a missing or broken file, nothing is suggested and `notice` tells the AI to ask what the user will do. Without a task, `install` is empty: a dependency list does not say what is missing. A task without a signal does not fall back to the project.

## Files

- `packages/core/src/node/recommend.ts` — `recommend`, `taskWords` and the limits (R1 to R7)
- `packages/core/src/node/project-signal.ts` — `projectDependencies`, `projectSignal` (R9)
- `packages/cli/src/mcp/recommend-tool.ts` — the `recommend` tool and its `notice` (R1, R8)

## Tests

- `packages/core/test/recommend.test.ts` — the words of the reason, what never comes in, the order of the search, the limits, ids outside the pattern (R3 to R7)
- `tests/test-connector-requests.mjs` — with the real catalog, 26 requests in both languages and the four of the home page, in each AI: `install` only has what the search answers, in its order (R6, R7)
- `packages/cli/test/controller.test.ts` — "recommend (advisor)": a fake home that stays the same, the commands and their undo, the real catalog, no signal, the open project, unknown client (R1 to R4, R6, R8, R9)

## Known failures

- The match is by words and synonyms, the same as `search_catalog`: a task the catalog has no word for finds nothing in either.
- A router written by an older version does not cite `recommend` until the library writes it again; the AI finds the tool in the list.
- Most catalog items have no token estimate yet (`operations/catalog-security.md` R28): `tokens` is `null`.
