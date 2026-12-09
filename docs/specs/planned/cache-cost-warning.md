# Cache cost warning

> Status: planned · Area: manager

## What it does

Switching profiles or enabling and disabling an item changes the start of the prompt of an open Claude Code session. That session's prompt cache stops being valid and the whole conversation is read again, once. Before the user confirms, the window says how many sessions are in this situation and up to how many tokens will be reprocessed, next to the savings of the switch. The terminal and the MCP connector give the same warning. It only warns: it never blocks, it never changes anything. The modals come from `planned/profiles-screen.md`.

## Rules

**Finding the sessions**
R1. `sessoesAbertas({ claudeDir, agora })` reads only `<claudeDir>/projects/<pasta>/*.jsonl`, one level. A subfolder (subagents) is not included. A file not changed in the last hour is not even opened. Only the `claude` AI: Cursor and Codex return an empty list.
R2. From each file, what counts is the last `type: "assistant"` line, without `isSidechain: true`, with `message.usage`, in the last 256 KiB (the first, cut line is thrown away). Without such a line, the file is ignored.
R3. The session is warm when `agora` minus the line's `timestamp` is up to 300 s, or up to 3600 s if `usage.cache_creation.ephemeral_1h_input_tokens` is greater than 0. Outside that the cache has already expired and the session is not included. The math does not tell an open session from one closed a moment ago: the cache is valid in both.
R4. The session's `tokens` is `input_tokens` + `cache_creation_input_tokens` + `cache_read_input_tokens` of the line, with a value that is not a number counting as 0. It is the size of the last prompt sent, read from the history: it is not an estimate and does not take `~`.
R5. Each session comes out as `{ projeto, tokens, expira }`: `projeto` is the last segment of `cwd` (or `null`), `expira` is an ISO instant. The list goes from the largest `tokens` to the smallest, with up to 5 sessions; `total` adds up all warm ones. No full path, message text or session id leaves. Nothing is written.

**When it warns**
R6. `avisoDeCache(itens, sessoes)` returns `{ sessoes, tokens, maior }` (how many, the `total` and the largest `tokens`) or `null`. It is `null` when there is no warm session, when the change is in an AI other than `claude`, or when all items are `mcp`, `plugin` or `agente`: those only apply in a new session (`reiniciar`, [specialist-context controller.ts](https://github.com/Howlks/specialist-agent/blob/v2.0.0/src/core/node/controller/controller.ts)) and the open session stays as it is. With `--ai all`, only the `claude` items count.
R7. In the window, the item's `kind` `mcp` or `plugin` counts as in R6. Another `kind` (`skill`) gives a warning.

**Where it shows**
R8. The window's `sessoes()` call does not require the key: it answers `{ sessoes, total }` of R5, only reads, and does not create a pending request. Changes `manager/window-confirmation.md` R7.
R9. The apply-profile modal and the back-to-the-previous-state modal (`planned/profiles-screen.md` R15 and R17) call `sessoes()` when they open and, with a warning (R6), show: "N sessão(ões) aberta(s): a troca reprocessa até X tokens uma vez, sem o cache". With `economia` greater than 0, the next line says "e poupa ~Y tokens em cada mensagem". "Confirmar" does not wait for the call, and its failure goes away with no error.
R10. The bulk enable or disable modal (`manager/window-confirmation.md` R12) shows the same text, with the batch items in R6.
R11. Enabling or disabling an item and "Desativar todos" (no modal, R13 there) go straight to the queue. The window calls `sessoes()` at the same time and, with a warning, shows the R9 text in a toast, besides the "Na fila" ("Queued"). Changes `window-confirmation.md` R13.
R12. Terminal: `profile <nome>` and `profile --restore`, with the plan printed and before the `[s/N]`, show the line "Sessão aberta: N, até X tokens reprocessados" when R6 gives a warning. `--dry-run` shows the line too. Changes `core/controller-profiles.md` R16.
R13. MCP: `activate_profile` and `restaurar_contexto` carry `cache` in the answer, the R6 object or `null`. The answer is not blocked by it. Changes `planned/advisor.md` R13 and `planned/profiles-screen.md` R23.
R14. The texts come out in Portuguese and in English. Demo mode returns a sample session in `sessoes()`, so the modals show the warning.

## Files

- `specialist-context: src/core/node/controller/sessoes.ts` (new) — `sessoesAbertas` and `avisoDeCache` (R1 to R7)
- `apps/manager/src/agent/rpc.ts` — `sessoes` call next to the ones that do not require the key, with `claudeDir` from `apps/manager/src/agent/env.ts:56` (R8)
- `apps/manager/src/shared/api.ts:36` — `SaCalls` with `sessoes` (R8)
- `apps/manager/src/interface/src/state/actions.ts:198` — `toggle`; `:210` — `disableIdle` (R11)
- `apps/manager/src/interface/src/features/perfis/` (new, from `profiles-screen`) — the text in the profile modals (R9); the bulk modal (R10)
- `apps/manager/src/interface/src/api/demo/index.ts` — sample `sessoes`; `i18n/pt/base.ts` and `i18n/en/base.ts` — texts (R14)
- `packages/cli/src/commands/profile.ts:69` — the line in the plan (R12); `packages/cli/src/mcp/context-tools.ts` — `cache` (R13)

## Tests

- **Sessions and warning (R1 to R7):** `packages/core/test/sessoes.test.ts` (new) — fake home (`packages/core/test/fake-home.ts`) with histories: a session at 4 minutes and one at 6 minutes (the second left out); a 1-hour session with `ephemeral_1h_input_tokens` and without; sidechain and subfolder ignored; a 1 MB file with the `usage` at the end; without `usage` ignored; sum of `tokens`; 6 sessions give 5 in the list and `total` of the 6; `cwd` comes out only as the last segment; `snapshot` equal before and after; `avisoDeCache` gives `null` with only `mcp`, `plugin` and `agente`, with AI `cursor` and with no session, and gives a warning with one `skill`.
- **Window (R8 to R11, R14):** `apps/manager/tests/agent/confirmation.test.ts` (changes) — `sessoes` without the key answers 200 and creates no request. `apps/manager/tests/interface/perfis.test.tsx` (new, from `profiles-screen`) and `apps/manager/tests/interface/window.test.tsx` (changes) — profile modal with the text and the savings; `Confirmar` free with `sessoes()` failing; bulk with the warning; enabling an `mcp` without a warning and a `skill` with a warning, besides the "Na fila".
- **Terminal and MCP (R12, R13):** `packages/cli/test/perfil-janela.test.ts` (new, from `profiles-screen`) — the line before the `[s/N]` and in `--dry-run`. `packages/cli/test/controller.test.ts` (changes) — `cache` in `activate_profile` and `restaurar_contexto`, and `null` with no session.

## Known failures

- Today nothing warns: `apps/manager/src/interface/src/state/actions.ts:178` enables and disables with no text, and `packages/cli/src/commands/profile.ts:69` applies without showing the effect on the session.
- The warning for a single enable or disable arrives together with the job, not before it. Asking for confirmation there changes the choice of `manager/window-confirmation.md` R13 and is not in this spec; the user can still cancel from the "Fila" ("Activity") screen.
- suspected: the history format (`message.usage`, `cache_creation.ephemeral_1h_input_tokens`) belongs to Claude Code and may change without notice. A line that does not match what is expected is ignored (R2), and the warning goes away instead of being wrong.
- suspected: `agora` minus the `timestamp` does not see a cache renewed by another window on the same computer after the last line written. The warning stays at the limit, never above the prompt size.
- Usage reads the whole history in another way (`apps/manager/src/agent/usage.ts:68` goes down up to 4 levels). This spec reads only the first level and does not reuse that function.
- Outside this spec: Cursor and Codex (no history with cache counts; `manager/manager-across-ais.md`); warning on install, update and remove; a setting to silence the warning; changes to `CLAUDE.md` and `perfis.json` outside the controller.
