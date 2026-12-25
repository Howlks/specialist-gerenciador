# Profile requests from the terminal and the connector

> Status: ready · Area: core and manager

## What it does

Nobody's profile changes without a yes. `specialist-agent profile <name>` and `profile --restore` hand the change to the open manager window, where the user confirms in the same modal as the "Perfis" screen (`manager/profiles-screen.md` R15 and R17). Without such a window, the terminal shows the change and asks. The MCP connector only prepares: it returns the plan and the command, and sends nothing.

## Rules

R1. `POST /api/request` also accepts `{ profile: { id, ai } }` or `{ restore: { ai } }`, and nothing else in the body. Another shape, an id out of format, an unknown profile, an `ai` outside `AIS` or missing from the computer, and `restore` with no active profile get 400 `profile`. The answer is `{ ok: true, window }`: whether an open window got the request. The request carries only the id and the AI: the window reads the plan from the core (`profilePreview`, `restorePreview`).
R2. A window that can show the request says so when it opens the events: `GET /api/events?profile-requests=1` (`PROFILE_REQUESTS`). Only those windows get the `profileRequest` event, with the body of R1. Nothing is kept and no window is opened: with none of them, `window` is `false`. A profile request does not touch the pending install request (`manager/external-requests.md` R3), and it never changes the disk. A window without the window key does not say so. The window goes to "Perfis" and opens the confirmation; one already open stays, and the request waits for it to close. A job for the same AI closes it in the other windows, and so does a no (R6).
R3. In the terminal, the team policy is checked first (`core/team-policy.md` R15). Then:
- `--dry-run` shows the change; it neither asks nor sends.
- With one AI to change and a window that got the request, it says to confirm in the window and exits with 0.
- Otherwise it shows the change and asks `[s/N]` (`[y/N]` in English). There is no `--yes`. Any answer but yes changes nothing and exits with 0. `--ai all` with more than one AI asks here, once, for all of them.
- Without an interactive terminal, nothing changes and it exits with 1.
- After the yes, the change is computed again: if the items are not the ones shown, nothing changes and it exits with 1.
- `--restore` with no active profile asks nothing.
R4. In the connector, `activate_profile` and `restore_profile` (no parameters) simulate the change in the client's AI and return `enabled`, `stored`, `savings`, `restart`, `command` and `notice`. `restore_profile` adds `active`: `false`, with only a `notice`, when no profile is active, and otherwise `profile`, the active one. They never change the disk and never send the request: a request the AI could send on its own would open a confirmation the user did not ask for. The user runs `command`, and R3 applies.
R5. The plan the terminal prints, and the answer of both tools, carry the warning of `manager/cache-cost-warning.md` when the change costs open Claude Code sessions their cache (R6 there): the terminal in the window's words, the tools as `openSessions` (`count`, `tokens`), with a `notice` that asks the AI to say it first.
R6. Closing the confirmation of a request without applying it answers it for every window: the one that closed it calls `dismissProfileRequest` with the body of R1, which needs the window key, and the agent sends `profileAnswered` to all of them. There the same request leaves, open or waiting. A confirmation being applied stays, and so does one the user opened by a click in that window; when the request comes for a change already open by a click, it becomes the request's.

## Files

- `apps/manager/src/agent/server.ts:401` — `ROUTES.request`, the answer (R1); `apps/manager/src/agent/profiles.ts` — `readProfileRequest` and `canShow` (R1)
- `apps/manager/src/agent/events.ts` — `sendProfile` (R2); `apps/manager/src/shared/routes.ts` — `PROFILE_REQUESTS`
- `apps/manager/src/interface/src/api/http.ts` — the parameter; `apps/manager/src/interface/src/state/request-actions.ts` — `receiveProfileRequest` (R2), `profileAnswered` (R6)
- `packages/cli/src/agent/open.ts` — `askProfile` (R3); `packages/cli/src/commands/profile.ts` — `change`, the question (R3)
- `packages/cli/src/cache-cost.ts` — `cacheCost` and `cacheText` (R5)
- `packages/cli/src/mcp/context-tools.ts` — `activate_profile` and `restore_profile` (R4, R5)

## Tests

- `apps/manager/tests/agent/agent.test.ts` — the request with and without a window that shows it, one that does not say so gets nothing, and each 400 of the shape (R1, R2); `apps/manager/tests/agent/profiles.test.ts` — an unknown profile, an absent AI and no active profile (R1). `apps/manager/tests/interface/events.test.ts` and `apps/manager/tests/interface/profiles.test.tsx` — the parameter, the confirmation, the wait and the other window (R2), the no that leaves the others (R6). `apps/manager/tests/agent/requests-and-modals.test.ts` — the call: its shape, the key and the event (R6).
- `packages/cli/test/profile-requests.test.ts` — a fake agent with a window, without one, refusing, older, absent and of another process; the terminal with a window, the question answered yes and no, no interactive terminal, several AIs, a change while the question was open and the cache warning (R3, R5); both tools with the plan and the warning, nothing sent and the home unchanged (R4, R5).

## Known failures

- With several windows open, all of them show the request; the first one that confirms closes the others.
