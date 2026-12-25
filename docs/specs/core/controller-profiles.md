# Controller: profiles

> Status: ready · Area: core

## What it does

A profile turns on only what a task uses (video, web, data, games...) and stores the rest in the library. The profiles are the `specialist-context` library's ([Howlks/specialist-agent](https://github.com/Howlks/specialist-agent), pinned at `3.0.0`). `specialist-agent profile <name>` applies one; `profile --restore` goes back to the state before the first profile. Both show what changes and ask before writing. The MCP tools only show what would change.

## Rules

R1. What a profile is, which items belong to it and what applying and restoring do are the library's rules: [Controller, "Profiles"](https://github.com/Howlks/specialist-agent/blob/v3.0.0/docs/areas/controller.md#profiles). That covers the default profiles (`video`, `web`, `data`, `games`, `dev`, `terminal`, `local`, `reverse`), `profiles.json` and the user's profiles in it, the order in which an item matches, the link with the catalog, the pinned items and plugins with hooks, the state before the first profile, the `#2` suffix and an unreadable `profiles.json`.
R2. The manager passes its own catalog to the library, so the default profiles take the items of the packs of their theme and installed items get the catalog's tags.
R3. `profile` without a name lists the profiles, the active one in each AI, the pinned items and the commands. `profile <name>` shows the plan, asks and applies it (`context-budget.md` R9); `--dry-run` shows the plan without touching anything. One profile at a time: a second name is a usage error.
R4. `--ai` not given: Claude Code, or the first AI present. `--ai all` applies to all of them (`controller-library.md` R4).
R5. `profile pin <x>` and `profile unpin <x>` change the pinned list and keep the other keys of `profiles.json` as they were. `pin` warns about a name that matches no installed item, and still pins it. `pin`, `unpin`, `export` and `import` (and `fixar` and `soltar`, in the library) are reserved words; without a target, a usage error. `profile export` and `profile import` share a profile as a `SAP-` code (`core/shared-profiles.md`).
R6. `profile --restore` asks too (`context-budget.md` R9); with a name, it is a usage error. Without an active profile, it says so and suggests `library return --all`; exits with 0.
R7. The result names the AI and the profile, what turned on, what was stored, what stays (pinned or with hooks), the savings in tokens and that MCP servers, plugins and agents change in a new session. A profile with `tools` also shows the tools of each connector (`per-tool-profile.md`). An item that fails makes `profile` and `--restore` exit with 1; an unknown profile name too.
R8. `activate_profile` (MCP) never changes the disk. It simulates the profile only in the AI of the MCP client and returns `enabled`, `stored`, `savings` and the `command` `specialist-agent profile <name> --ai <ai>`, which the user runs in the terminal (`mcp-connector.md` R9). `restore_context` previews the way back in the same manner (`context-budget.md` R8).
R9. The active profile also matters outside this command: `find_skills` suggests a profile for the task (`controller-router-and-suggestion.md` R8) and the recommendations skip servers that match the active profile (`controller-cost-measurement.md` R5).

## Files

- `packages/cli/src/commands/profile.ts:81` — `profile`; `:30` — `list`; `:49` — `askedAis` (R3 to R6)
- `packages/cli/src/commands/library.ts:45` — `showChange`, the result (R7)
- `packages/cli/src/context-controller.ts:25` — `openController`, with the manager's catalog (R2)
- `packages/cli/src/mcp/context-tools.ts:64` — `activate_profile` (R8)
- In the library: [profiles.ts](https://github.com/Howlks/specialist-agent/blob/v2.0.0/src/core/controller/profiles.ts), [catalog-link.ts](https://github.com/Howlks/specialist-agent/blob/v2.0.0/src/core/controller/catalog-link.ts) and `applyProfile` in [controller.ts](https://github.com/Howlks/specialist-agent/blob/v2.0.0/src/core/node/controller/controller.ts#L380)

## Tests

- `packages/cli/test/controller.test.ts:244` — `profile` asks, turns on and stores, and `--restore` asks and leaves everything as before (R3, R6, R7); `:317` — pinning applies to the profiles (R5)
- `packages/cli/test/controller.test.ts:91-165` — `activate_profile` returns the `command` and the fake home stays the same (R8)
- `packages/cli/test/manager-store.test.ts:60` — a 3.2.0 store, with its profiles file, is not read: no user profile and no pin (R1)
- The library's own tests: "profiles" in `test/core/controller-pure.test.ts` and `test/core/controller-library.test.ts`.

## Known failures

- Library and profiles do not sync between computers on their own: they only move with a backup the person asks for (`manager/drive-backup-and-export.md`).
