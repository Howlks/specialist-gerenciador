# Profile requests from the terminal and the connector

> Status: planned · Area: manager

## What it does

The terminal and the MCP connector ask the open window to apply a profile or go back, and the user confirms there, in the same modal as the "Perfis" screen (`manager/profiles-screen.md` R15 and R17). Today the terminal's `profile` applies what was typed, and the connector returns the plan and the command.

## Rules

R1. `POST /api/request` also accepts `{ profile: { id, ai } }` and `{ restore: { ai } }`, with `open` (default false). An id out of format, an unknown profile, an `ai` outside `AIS` or missing from the computer, and `restore` with no active profile give 400. The response says whether a window is connected. The request carries only the id and the AI: the plan comes from the core.
R2. With a window connected, the request becomes a pending request (source `app`) and the `request` event: the window goes to Perfis and opens the modal. With no window and with `open`, the agent opens one and the request waits in it. With no window and without `open`, nothing is kept. The request never changes the disk.
R3. Terminal: with the agent running and a window connected, `profile <name>` and `profile --restore` send the request, say to confirm in the window and exit with 0. Otherwise they ask (`core/context-budget.md` R9). `--dry-run` neither asks nor sends.
R4. MCP: `activate_profile` and its restore tool send the request with `open` when the agent is installed, and still return the plan and the terminal `command`. They never change the disk.
R5. The plan the terminal prints and the answer of the MCP tools carry the cache warning of `manager/cache-cost-warning.md`: `openSessions` when `costsCache` says the change costs it.

## Files

- `apps/manager/src/agent/server.ts` and `apps/manager/src/agent/controller.ts` — the request (R1, R2)
- `apps/manager/src/interface/src/state/request-actions.ts` — opens the modal (R2)
- `packages/cli/src/commands/profile.ts` and `packages/cli/src/mcp/context-tools.ts` — R3 to R5

## Tests

- Requests with and without a window, with and without `open`, and each 400; the terminal with a fake agent, with a window and without; the MCP tools leave the home unchanged.

## Known failures

- `/api/request` only accepts catalog ids today (`apps/manager/src/agent/server.ts`).
