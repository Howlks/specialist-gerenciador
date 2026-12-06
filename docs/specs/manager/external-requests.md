# External requests

> Status: ready · Area: manager

## What it does

The website, the terminal and the MCP connector install nothing. They hand a request to the agent, and the window opens the plan or the confirmation. A call that tries to change something without the window key also becomes a request. Handling of the `specialist-agent://` link lives in `packages/cli` and `packages/core/src/link.ts` (see the core specs).

## Rules

R1. `POST /api/request {ids}`: from 1 to 200 ids, each one a text with fewer than 120 characters; otherwise 400 `ids`. It does not remove repeats nor check the id format. The action is always install, with source `app`.
R2. The agent drops what it does not know: in roll back, a key that is not in the last read of what is installed; in the other actions, an id outside the catalog. If nothing is left, nothing happens.
R3. There is only one pending request. A new request replaces the previous one, which is not announced unless its modal is open (R18).
R4. Accepted request: `request` event to the open windows. With no open window, the agent opens one.
R5. The pending request goes in `boot`. A window opened later still shows it.
R6. Window URL parameters, in this precedence: `?rollback=<key>` (source `link`), `?remove=a,b` or `?disable=a,b` (source `site`; `?disable=` comes from the `specialist-agent://disable` link, the website has no button for it), `?install=a,b` and `?code=SA-…` (source `site`; with `&from=terminal`, which the terminal `open` adds, source `app`). Each one also reads, for good, under its 3.2.0 name (`voltar`, `remover`, `desligar`, `instalar`, `codigo`, `de`), which the site and the terminal still write (`planned/english-names.md` R11); the English name wins when both come. The URL is cleared right after.
R7. URL lists: comma-separated, no empty entries, at most 200.
R8. `?voltar` only accepts a key of 1 to 200 characters without control characters (`ROLLBACK_KEY_RE`, `core/cli-rollback.md` R14) and opens the roll back confirmation, if there is a saved version for that key.
R9. `?codigo` is decoded by the agent (`decode`), which returns only catalog ids. A code that opens no item becomes a "não achei" (not found) warning, with the first 80 characters.
R10. The URL request opens first; the pending one from `boot` comes next, as a `request` event (R18). The URL one does not hide the pending one, not even when it opens nothing.
R11. Install opens the plan. Remove, disable, enable and update open the bulk confirmation. Roll back opens the roll back confirmation. Nothing runs before the click.
R12. In the plan and in the bulk confirmation, ids outside the catalog become a warning with up to 5 names; with all of them outside, nothing opens. In roll back, a key with no saved version opens nothing and warns "Sem versão anterior guardada" (No previous version saved). The pending request that opens nothing, or whose plan fails, leaves the agent (`dismissRequest`) after the warning.
R13. The bulk confirmation lists only what is installed and accepts the action. With none, the button is disabled. With at least one, it says which requested items are not installed there. With the list empty, the title counts the requested ids. While the first read has not finished, it shows "procurando" (Checking). The subtitle says the source: from the website (`site`), from a link (`link`) or from the terminal or the connector (`app`). In the plan, `site` and `link` have their own sentence and `app` shows the base folder.
R14. Closing (Cancel or Esc) the plan, the bulk confirmation or the roll back confirmation opened by the agent's pending request discards that request (`dismissRequest`), from any source. Closing the modal of the URL request or of a click in the window itself discards nothing.
R15. Without the window key, calling `install`, `update`, `toggle`, `remove` or `rollback` answers 403 `confirm` and stores a pending request with source `link` and the action (`install`, `update`, `enable`, `disable`, `remove`, `rollback`). `update`, `toggle` and `remove` carry the item id; `rollback` carries the key. `toggle`, `remove` and `rollback` with an unknown key return `null` without a request.
R16. Running `install`, `update`, `toggle`, `remove` or `rollback` from the window removes from the pending request the items the job serves, with the same action (install, for a request with no action; in roll back, the key). With no item left, the request leaves (R19). With some left, the rest stays pending and goes to the windows in the `request` event. A job for another item or another action does not touch it.
R17. A window without a key (`needWindow`) opens no request and closes the open modal.
R18. A `request` event with no modal open opens its modal. With a modal open (for example, a plan under review with "li os avisos" checked), the modal stays as it is, the request waits and the window warns "Chegou outro pedido" (Another request arrived); it opens when the modal closes. The same request again, with its modal open, changes nothing. The rest of a partly served request (R16) waits without a warning. The previous request's modal stops being the pending one's: closing it does not discard the new one. It closes when a new job arrives, from any window, with its action and one of its items, so nobody confirms twice. The `null` (R19) also removes the request that was waiting.
R19. A pending request that leaves (R14 or R16) sends the `request` event with `null`, once. The window showing that request's modal closes it, so nobody confirms twice; the modal from the URL or from a click in the window stays.
R20. Confirming in the window removes from the waiting request the items that became jobs, as the agent does (R16): it opens later with only the rest. Confirming the bulk confirmation of the pending request discards it (`dismissRequest`) before the jobs, with the items that are not installed there: the agent does not send the rest between one job and another. If creating a job fails, the window warns (`err.action`) and the request does not come back; a job that runs and fails stays in the Fila (Activity) screen like any confirmed action.
R21. A modal opened by a click in the window itself stays open when another window creates the same job. Confirming it anyway does not queue a second job: the queue returns the job that already covers its items (`job-queue.md` R28), and the window goes to the Fila (Activity) screen as usual.

## Files

- `apps/manager/src/agent/server.ts:401` — `ROUTES.request` (the `/api/request` path)
- `apps/manager/src/agent/start.ts:195` — `onRequest`: `/api/request` becomes a request with source `app`
- `apps/manager/src/agent/controller.ts:242` — `handleRequest`; `:328` the leaving request sends `request` with `null`, and the rest of a partly served request goes in `request`
- `apps/manager/src/agent/rpc.ts:119` — `inWindow`; `:296` and `:300` — `decode` and `dismissRequest`; `:401` — `handled` (R16)
- `apps/manager/src/interface/src/request-from-url.ts:19` — URL parameters; `apps/manager/src/interface/src/App.tsx:73` — URL request and the pending one from `boot`; `:62` — the waiting request opens when the modal closes
- `apps/manager/src/interface/src/state/request-actions.ts:66` — which modal opens; `:86` — `receiveRequest`, the pending request, the waiting one, the rest and the `null`; `:114` — `jobAdded`, the new job closes the modal of the replaced request; `:46` — `withoutHandled` (R20); `:160` — `confirmBulk`
- `apps/manager/src/interface/src/state/actions.ts:44` — open the plan and warn about unknown ids; `:232` — `confirmPlan` closes only its own plan (R20)
- `apps/manager/src/interface/src/features/modals/BulkModal.tsx:12` — bulk confirmation

## Tests

- `apps/manager/tests/interface/requests.test.tsx` — remove and disable: list, confirmation, cancel, nothing installed.
- `apps/manager/tests/interface/app.test.tsx` — an id outside the catalog warns in the plan instead of vanishing.
- `apps/manager/tests/agent/agent.test.ts` — `/api/request` with the terminal code reaches the agent.
- `apps/manager/tests/agent/confirmation.test.ts` and `versions.test.ts` — a call without a key becomes a pending request with the action (R15), with a fake controller.
- `apps/manager/tests/interface/requests-and-modals.test.tsx` — cancelling the pending request's modal discards it and the URL one does not (R14); `null` closes only the pending one's modal (R19); the URL request does not hide the pending one (R10); a new request with a modal open waits, and closing the previous modal does not discard it (R18); the same request again changes nothing, the rest waits without a warning and the new job closes the replaced request's modal (R18); the waiting one opens without what became a job, and the pending one's bulk is discarded before the jobs (R20); `?from=terminal` becomes source `app` and every 3.2.0 parameter name still reads (R6) and the bulk confirmation subtitle says the source (R13); bulk, roll back and plan with nothing known warn and discard the pending request (R12).
- `apps/manager/tests/agent/requests-and-modals.test.ts` — the leaving request sends `null` once (R19); a job for another item or another action does not touch the request, and the job that serves part of it leaves the rest (R16).
- No test: the `handleRequest` filter (R2).

## Known failures

None.
