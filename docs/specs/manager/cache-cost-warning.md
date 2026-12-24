# Cache cost warning

> Status: ready · Area: manager

## What it does

Switching profiles or enabling and disabling a skill changes the start of the prompt of an open Claude Code session. That session's prompt cache stops being valid and the whole conversation is read again, once. The window says how many sessions are in this situation and up to how many tokens will be read again, next to the savings of the switch. It only warns: it never blocks and it never changes anything.

## Rules

**Finding the sessions**
R1. `openSessions({ claudeDir, now })` reads only `<claudeDir>/projects/<folder>/*.jsonl`, one level. A subfolder (subagents) is not included. A file not changed in the last hour is not even opened. Only Claude Code: the other AIs keep no history with cache counts.
R2. From each file, what counts is the last `type: "assistant"` line, without `isSidechain: true`, with `message.usage`, in the last 256 KiB (the first, cut line is thrown away). Without such a line, the file is ignored.
R3. The session is warm when `now` minus the line's `timestamp` is up to 300 s, or up to 3600 s if `usage.cache_creation.ephemeral_1h_input_tokens` is greater than 0. Outside that the cache has already expired and the session is not included. The math does not tell an open session from one closed a moment ago: the cache is valid in both.
R4. The session's `tokens` is `input_tokens` + `cache_creation_input_tokens` + `cache_read_input_tokens` of the line, with a value that is not a number counting as 0. It is the size of the last prompt sent, read from the history: it is not an estimate and does not take `~`.
R5. It returns `{ count, tokens, sessions }`: how many warm sessions, the sum of their tokens, and up to 5 of them from the largest to the smallest, each with the last segment of its folder and when its cache expires. No full path, message text or session id leaves. Nothing is written.

**When it warns**
R6. `costsCache(ai, kinds)` says whether a change costs the cache: only in Claude Code, and only when some item is not a connector, a plugin or an agent. Those apply in a new session, so the open one stays as it is. With no warm session there is no warning.

**Where it shows**
R7. The window's `sessions()` call does not require the key: it only reads and does not create a pending request.
R8. The apply-profile and go-back modals (`manager/profiles-screen.md` R15 and R17) call it when they open and, with a warning, say how many sessions are open and up to how many tokens they read again, and, when the change saves tokens, how many it saves in each message. The confirm button does not wait for the call, and its failure shows nothing.
R9. The bulk enable or disable modal (`manager/window-confirmation.md` R12) shows the same text, with the items of the batch in R6.
R10. Enabling or disabling an item and "Desativar todos" (no modal, `window-confirmation.md` R13) go straight to the queue. Once the job is in, the window calls `sessions()` and shows the warning in a toast; a refused change warns of nothing.
R11. The texts come in Portuguese and in English. Demo mode returns a sample session, so the modals show the warning.

## Files

- `packages/core/src/node/open-sessions.ts` — `openSessions` (R1 to R5); `packages/core/src/cache-cost.ts` — `costsCache` (R6)
- `apps/manager/src/agent/rpc.ts` — `sessions` (R7)
- `apps/manager/src/interface/src/features/profiles/CacheWarning.tsx` — the text in the modals (R8, R9); `apps/manager/src/interface/src/state/actions.ts` — `warnCache` (R10)

## Tests

- **Sessions (R1 to R6):** `packages/core/test/open-sessions.test.ts` — histories at each limit, the one-hour cache, sidechains and subfolders, a long file, a history without counts, the sum and the list, and nothing but the last segment of the folder.
- **Window (R7, R8, R11):** `apps/manager/tests/agent/profiles.test.ts` — `sessions` without the key. `apps/manager/tests/interface/profiles.test.tsx` — the text in the modal, and the confirmation free when the read fails.

## Known failures

- The warning for a single enable or disable arrives with the job, not before it. Asking for confirmation there changes the choice of `manager/window-confirmation.md` R13; the user can still cancel from the "Fila" ("Activity") screen.
- suspected: the history format (`message.usage`, `cache_creation.ephemeral_1h_input_tokens`) belongs to Claude Code and may change without notice. A line that does not match is ignored (R2), and the warning goes away instead of being wrong.
- suspected: the math does not see a cache renewed after the last line written. The warning stays at the limit, never above the prompt size.
- Outside this spec: the terminal and the MCP connector (`planned/profile-requests.md` R5); warning on install, update and remove; a setting to silence it.
