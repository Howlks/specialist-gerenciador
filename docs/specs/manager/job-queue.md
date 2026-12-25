# Job queue

> Status: ready · Area: manager

## What it does

Every change becomes a job with steps. The queue runs one job at a time, shows the live log, allows cancelling and stops when a command asks for approval. The Fila (Activity) screen shows all of this.

## Rules

R1. One job at a time, in order of arrival.
R2. Job types: `install`, `update`, `enable`, `disable`, `remove`, `rollback` and `claude-update` (runs `claude update`, `claude-code-version.md` R10 and R12; its target is `claude`).
R3. States: `queued`, `running`, `waiting` (waiting for approval), `done`, `manual`, `error`, `canceled`.
R4. The list keeps up to 60 jobs. Those still to run never leave; the oldest finished ones leave.
R5. Log: up to 3000 lines per job, 2000 characters per line, with no ANSI codes. Blank lines are dropped and a lone `\r` becomes a line break. The window receives the last 400. Log sends are grouped in a single 120 ms timer, which sends the job that set it.
R6. Step types: `header` (opens an item), `mkdir`, `exec`, `shell`, `fn`, `note`, `copy`, `open`.
R7. `note`, `copy` and `open` become a manual step (`manual`). Only `open` with `auto` opens on its own (system settings).
R8. A step with `unlessExists` is skipped if the path already exists and, with `cloneOf`, is a clone of that address, with a line in the log that says the folder was used without updating. A folder that exists and is not a clone of that address makes the step fail, with the folder and the address in the log, in Portuguese and English, without touching it (`core/install-plan.md` R24). A step with `afterClone` runs only when the `unlessExists` step of that folder ended `ok` in the same job; otherwise it is skipped, so the fetch and checkout of the analyzed commit never touch a folder that already existed (`core/install-plan.md` R26). When a step with `afterClone` ends in error or is cancelled, the queue removes that folder, which the same job had just cloned, with a line in the log in Portuguese and English, so the next install clones again instead of reusing a clone at a commit that was not analyzed.
R9. An error in an item's step skips the following steps of that item and moves on to the next item.
R10. An error in a step outside an item (prerequisite), without tolerance (`lenient`), ends the job.
R11. Final state: `error` if any item or step failed; otherwise `manual` if a manual step is left; otherwise `done`.
R12. Approval: the job stays in `waiting` with the command and the sha256. Accepting runs the step again; refusing fails the step.
R13. Cancelling a queued job marks it `canceled` and runs what comes after each job (R15), without running the steps. Cancelling a running or waiting job also kills only the processes its steps opened through the agent's executor, including those of `fn` steps, and tells the `fn` steps it was cancelled. A process opened outside the queue, such as those of the scan and the update check, goes on until it ends. Cancelling while waiting for approval keeps `canceled`.
R14. "Limpar" (Clear) removes the finished jobs, returns the list to the window that asked and sends the new list to every window through the `jobs` event; each window replaces the list it has with it.
R15. After each job: an install with `ok` marks the item in the registry; a roll back with `ok` removes the used version; it rescans, which removes the saved version that became equal to the one in use (see `rollback-skip-whats-new.md`, R10); it syncs the account; on install, update and roll back, it rechecks the targets' updates.
R16. In the window, a job in `waiting` always stays open and does not close: clicking its head does nothing, and the approval box shows anyway. Running, queued or the first in the list opens on its own, and the user can close and open it. After the wait, the job stays open until the user closes it.
R17. The window shows: state, progress bar, approval (accept or refuse), "Sua vez" (Your turn) (copy command, open page, mark as done), steps, log and "copiar log" (copy log).
R18. An update job shows "Novidades da versão" (What's new) for up to 5 items, leaving out an item that failed or was cancelled, where nothing changed. A step that never ran (R9, R10, R13) shows a dash and "(não rodou)" (did not run), and one that was not needed (R8) shows "(não precisou)" (not needed): only a step still to run shows the clock. How long ago a job started reads "agora" (now) up to 10 seconds, also with the screen's clock behind.
R19. When a job already in the window's list moves to `done`, `manual` or `error`, the window shows a toast, once per job. `canceled` does not notify, nor does a job that reaches the window already finished. With "Avisos" (notifications) on, browser permission granted and the window out of view, it also sends a notification.
R20. `cancel`, `clearJobs` and `answer` ask for the window key.
R21. Accepting only counts with the sha256 shown (R12): the agent compares the received text (up to 2000 characters) with it, and any other text fails the step with the log line `! Aprovação com outro código: negado. / Approval with a different code: denied.`, without running the command again. The window sends the approval's sha256.
R22. An `exec`, `shell` or `fn` step creates the `cwd` if it does not exist. A missing program puts `! <arquivo>: not found` in the log and the step fails, unless `lenient`. A step with `refreshPath` (the prerequisites) rereads the PATH after running.
R23. An exception in a step becomes `error`, even with `lenient`. Outside an item, with `lenient`, the job goes on.
R24. Progress bar: 100% in any final state; before that, steps in `ok`, `error`, `manual`, `skipped` or `canceled` over the total, not counting `header`. The Cancel button only shows in `queued`, `running` and `waiting`.
R25. With "Avisos" (notifications) on, the notification permission is asked on the click that starts a job; turning "Avisos" on in the settings also asks.
R26. A job that reaches the window removes its targets from the pending list.
R27. Each `exec` or `shell` step has two limits: 15 minutes without any output and 2 hours in total. A `timeout` field (ms) in the step itself replaces both. When one runs out, the job's processes die, the step becomes `error` as in an exception (R23) and the log gets a line with the limit.
R28. The queue does not create a job when a job still in `queued`, `running` or `waiting`, of the same type, already covers all its items (`targets`): it returns that job. The same removal confirmed in two windows, or twice, runs once. A job without items is always a new one; a finished job covers nothing.
R29. The queue lives only in the agent's memory: restarting the agent drops the jobs and their logs, and a job cut by a restart does not resume (its processes die with the agent). The history of what was installed, updated or removed is the `job` line in `log.md` R8.
R30. An `fn` step has no queue time limit of its own: each program it opens has its own (the `claude` command from 1 to 5 minutes, `claude update` 5 minutes, the wait for the administrator window 15 minutes), and the approval wait ends at 30 minutes (R12); the other `fn` steps are file operations.
R31. A job's head opens and closes it on a click (R16). For the keyboard and the screen reader, the arrow at the end of the head is its own button, named "Passos e log: `<título>`" (Steps and log: `<title>`), with `aria-expanded`; it points down when closed and up when open, so it never looks like an "x" next to "Cancelar". The head itself is not a button, so "Cancelar" (Cancel) is never inside another button, and "Cancelar" carries the job's title for the screen reader ("Cancelar: `<título>`"). The log takes the focus to scroll and is a region named "Log da tarefa" (Task log).

## Files

- `apps/manager/src/agent/jobs.ts:62` — the queue; step and time limits in `:89`; running a job in `:195`; cancel, answer and clear in `:273`
- `apps/manager/src/agent/rpc.ts:378-382` — `cancel`, `answer` and `clearJobs` coming from the window
- `apps/manager/src/agent/controller.ts:245` — what runs after each job
- `apps/manager/src/agent/exec.ts:125` — child processes; `:276` — the job mark on each process and killing only its own
- `apps/manager/src/interface/src/features/activity/ActivityScreen.tsx:42` — which jobs open and "Limpar" (Clear)
- `apps/manager/src/interface/src/features/activity/JobCard.tsx:19` — job card; the head, the arrow and "Cancelar" (R31)
- `apps/manager/src/interface/src/features/activity/JobLog.tsx:5` — the log, a named region (R31)
- `apps/manager/src/interface/src/features/activity/ManualSteps.tsx:9` — "Sua vez" (Your turn)
- `apps/manager/src/interface/src/state/events.ts:13` — job reaching the window and end toast
- `apps/manager/src/interface/src/lib/notify.ts:12` — permission request (`:12`) and notification (`:26`)

## Tests

- `apps/manager/tests/agent/core.test.ts` — steps, manual step, tolerated error, approval, cancel, limit of 60 and order; an acceptance with another text is denied and the command never gets it (R21); the same action confirmed twice returns the job still to run (R28); `:561` — cancel kills only the job's processes (`exec` and `fn` step), the 15-minute and 2-hour limits and the step `timeout` (R13, R27).
- `apps/manager/tests/agent/install-plan.test.ts` — a folder that already exists and is not a clone of the address fails without changes; a clone of the same address is skipped (R8); the fetch and checkout of the analyzed commit run only after a fresh clone, and a failed fetch removes that clone so the next install clones again (R8).
- `apps/manager/tests/interface/regressions.test.tsx` — the "há quanto tempo" (how long ago) moves forward with the screen open and starts at "agora" (now); the new version and the steps of a failed and of a cancelled update (R18).
- `apps/manager/tests/agent/installed-and-discover-screens.test.ts` and `apps/manager/tests/interface/installed-and-discover-screens.test.tsx` — "Limpar" (Clear) sends the `jobs` event and the window replaces the list (R14).
- `apps/manager/tests/interface/ux-audit-2.test.tsx` — the arrow button with the job's name and `aria-expanded`, opening and closing from it and from the head, "Cancelar" with the title and outside any button, the named log, in Portuguese and English (R31).
- `apps/manager/tests/agent/ux-audit-styles.test.ts` — the arrow is a plain button that turns up when open (R31).
- Approving and cancelling from the window and the end toasts have no test.

## Known failures

None.
