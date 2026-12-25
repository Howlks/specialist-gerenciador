# Install plan and advanced use

> Status: ready · Area: manager

## What it does

Before installing, the window shows the plan: what goes in, what is missing on the computer, the warnings and all the commands. Only the click on "Instalar" (Install) puts the job in the queue. Advanced-use items require the user to check that they read the warnings.

## Rules

R1. The plan opens from: Discover, drawer, Packs, suggestions, chosen on the website, warning about a missing `claude`, and external requests.
R2. Repeated ids are merged. Ids outside the catalog become a warning, from any source (including the window itself); with all of them outside, the plan does not open.
R3. While the agent builds the plan, the modal shows "carregando" (loading), without a close button (Esc or a click outside the box closes it). The answer only goes in if that plan is still open: closed or replaced by another modal, nothing reopens or is replaced. If it fails, it closes the plan (only it) and warns.
R4. Each item shows with a state: goes in (with "vem junto porque X precisa" (comes along because X needs it) when it is a dependency), manual step, or skipped (with the reason).
R5. Prerequisites: each tool becomes a chip with an icon (check when present, x when missing, i when unknown), the name and, only when missing, " · vou instalar" (I will install). The icon has a name for the screen reader: "já tem", "falta" or "não verificado" (in English, "already there", "missing" or "not checked"). The explanation goes in the `title`.
R6. Warnings: the core ones (`core/install-plan.md`, R15 and R22), which the agent sends with the type and the ids: risk in the security analysis, does not run on this PC, runs at the limit, unknown whether it runs, downloads large models, new project (with the catalog's `starThreshold` in the text, 500 when missing) and PyTorch version. The window only writes the text, in Portuguese or English, with the names in its own language. The risk warning does not ask for the "li os avisos" (read-the-warnings) check (R15 applies only to advanced use). In the drawer, the new-project alert and the "popular" point of security also carry the catalog's `starThreshold`.
R7. "Ver os comandos (n)" (See the commands (n)) lists everything that will run, by item. With no command to run, only steps the agent does itself (such as registering a connector in another AI), it reads "Ver o que vai ser feito (n)" (See what will be done (n)). `(terminal) $` marks what the user runs by hand; `→` marks pages; `i` marks notes. The list scrolls inside the modal, so it is a region named "Comandos do plano" (Plan commands) that the keyboard reaches with Tab and scrolls with the arrows.
R8. The subtitle says the source: from the website, from a link, or the base folder.
R9. The footer carries the plan's legal text.
R10. "Instalar (n)" (Install (n)) is disabled with no active item. Then the title says "Nada para instalar" (Nothing to install), the disabled button says only "Instalar" (Install), so "Instalar 0 itens" (Install 0 items) shows nowhere, and a note under the list says the reason is next to each item.
R11. Advanced use: an item marked `advanced`, or a marked pack that applies to the item.
R12. A marked pack applies to an item when the item only exists in marked packs.
R13. The plan warns about a marked pack when: it applies to some active item, or the whole pack comes in the plan (even with items already installed and skipped).
R14. The plan's warning lists the risk of each pack from R13 and, for each active item with its own `advanced` mark, the risk and, when there is one, the network warning. An item that is advanced use only through the pack does not show in that list: the catalog does not let an item without its own mark have `risk` or `network` (`scripts/validate.mjs:55`), so there is no network warning of it that could be missing.
R15. With any advanced-use warning, "Instalar" (Install) is only enabled after checking "li os avisos".
R16. The item drawer shows the full warning, without the checkbox: the marked item's risk, the risk of each pack that applies to it, the network and the footer.
R17. The pack card shows another warning: the marked pack's risk and "Tem item de uso avançado" (It has advanced-use items) with the names of the items with their own mark.
R18. The "uso avançado" (Advanced use) mark shows on the item (Discover and drawer) when it applies by R11, and on the pack when it is marked or has some item with its own mark.
R19. Confirming asks for the notification permission (if turned on) and sends to the agent the requested ids and the "li os avisos" check. With the job created, it closes the modal and the drawer and goes to the Fila (Activity) screen. With no job (403 `confirm`), the window does not go to the Fila (Activity) screen (see `window-confirmation.md`, R10 and R17).
R20. On `install`, the agent requires the window key and builds the plan again with the ids it received. With an advanced-use item or pack in that plan (the R11 to R13 computation, the same as the window's) and without the "li os avisos" check, the call fails with 400 `warnings`, with no job. A plan without advanced use does not ask for the check. Once accepted, the call removes those ids from the pending install request (with no id left, it leaves) and puts the job in the queue. `plan` only reads and does not require the key. `plan` also returns `fingerprint`, the SHA-256 of what the plan runs (the steps without `run` and each item with its status), and the window sends it back on `install`: when it differs from the plan built now (the catalog, the PC or the `reportedGpu` setting changed in between), the call fails with 400 and creates no job, and the window shows the new plan in the same modal with "O plano mudou desde que abriu (catálogo ou PC)" (The plan changed since it opened (catalog or PC)), asking for "li os avisos" again. An `install` without `fingerprint` (a window from before this rule) runs as before.
R21. Closing the plan opened by the agent's pending request discards that request, from any source (website, link, terminal or connector). The plan from the URL or from a click in the window discards nothing. The pending request whose plan fails or does not open (all ids outside) also leaves the agent, after the warning.
R22. A blocked item (`core/install-plan.md` R27) shows skipped with "Bloqueado pela curadoria" ("Blocked by curation") and curation's note, in the window language. On `install` the agent gives a blocked item no step even if its plan had one (`isBlockedItem`, again in `installPlan`) and refuses (`blocked`, 400) a call whose ids are all blocked, with or without the window key, before it stores a request or opens the window; no job is created. `update` gives a blocked item no step (`updateSteps`), so nothing enters the queue: curation often blocks a bad new release.
R23. Weight in the conversation: each item that goes in (installed or manual) and has the catalog's `tok` (`core/catalog-format.md` R21) shows `~<n> tokens na conversa` (`~<n> tokens in the conversation`) after its remark, with the number compact in the window language. Below the list, `Peso na conversa: cerca de <total> tokens a mais em cada conversa, enquanto estes itens estiverem ligados.` (`Weight in the conversation: about <total> more tokens in every conversation while these items are on.`) sums those items, followed by `(<n> itens não têm estimativa.)` (`(<n> items have no estimate.)`) when some active item has no `tok`. A skipped item does not count. With no estimate at all, neither line shows. It is information, not a warning: it never asks for `li os avisos`.
R24. A plan with a connector for Claude Code that can have limits (`core/sandboxed-connector.md` R12) offers "Instalar com limites" ("Install with limits"), off, on a Linux that passes the trial of that spec (R18). On, the person types the addresses, the folders and the variables; each change plans again, a refused entry shows its reason in its field, and the button waits for the plan of the last ones. `plan` and `install` take the lists, and the agent checks them and the computer each time. With limits, a connector that cannot have them is skipped with the reason; one that Claude Code already has is too, and the reason says to remove it first. Where there are none (Windows, Mac, a Linux without bubblewrap, another AI, a remote connector) the plan says so and why, and installs without them.

## Files

- `apps/manager/src/interface/src/features/plan/PlanModal.tsx:19` — plan content; the weight in the conversation (R23) right after `active`
- `apps/manager/src/interface/src/features/plan/planWarnings.ts:6` — warnings text; `apps/manager/src/agent/ops.ts:83` — the core warnings in the plan
- `apps/manager/src/interface/src/features/advanced/AdvancedNotice.tsx:10` — warnings of the drawer, the pack card and the plan (with the checkbox, line 55)
- `apps/manager/src/interface/src/lib/catalog.ts:14` — advanced-use rules; `packages/core/src/catalog.ts:359` — the plan computation, a single one for the window and the agent
- `apps/manager/src/interface/src/features/packs/PacksScreen.tsx:36` — mark and warning on the pack card
- `apps/manager/src/interface/src/state/actions.ts:45` — open the plan; `:138` — close; `:221` — confirm
- `apps/manager/src/agent/rpc.ts:222` — `plan`; `:272` — `install`, with the "li os avisos" check; `:672` — `planFingerprint`, the `fingerprint` of R20
- `apps/manager/src/agent/ops.ts:57` — plan in the agent
- `apps/manager/src/interface/src/features/plan/PlanModal.tsx:29` — the blocked reason of a skipped item; `apps/manager/src/agent/ops.ts:84` — no step for a blocked item; `apps/manager/src/agent/rpc.ts:177` — the `blocked` refusal; `apps/manager/src/agent/ops.ts:106` — no update step (R22)
- `apps/manager/src/interface/src/features/plan/ConnectorLimits.tsx` — the lists and the reasons; `apps/manager/src/shared/limits.ts` — which connectors of a plan can have them (R24)

## Tests

- `apps/manager/tests/interface/app.test.tsx` — plan, confirmation and Fila (Activity); mark on the item card and checkbox in the plan; marked pack with a lone item.
- `apps/manager/tests/interface/advanced.test.ts` — advanced-use packs in the plan (whole, exclusive item, partly installed); the pack mark, which counts only items with their own mark, gives the same result as counting the item mark of R11, in a made-up case and on every pack of the catalog (R18).
- `apps/manager/tests/agent/confirmation.test.ts:210` — advanced-use `install` without the check fails with `warnings` and creates no job; with the check, it runs (R20).
- `apps/manager/tests/agent/confirmation.test.ts`, `apps/manager/tests/agent/install-plan.test.ts` and `apps/manager/tests/interface/window.test.tsx` — a plan changed between `plan` and `install` fails with 400 and creates no job, the same plan runs, a call without `fingerprint` runs; the real plan's `fingerprint` is stable and changes with the commands; the window shows the new plan in the same modal (R20).
- `apps/manager/tests/interface/window.test.tsx:141` — confirming with 403 does not go to the Fila (Activity) screen, and the call carries the check (R19).
- `apps/manager/tests/interface/install-plan.test.tsx` — risk, `none`, PyTorch and new-project warnings with the catalog's limit; the drawer's "popular" point with the limit, in both languages (R6); icon name of each prerequisite for the screen reader (R5); the weight in the conversation per item and in total, in both languages, the count of items without an estimate and no line without any (R23).
- `apps/manager/tests/agent/install-plan.test.ts` — the agent's plan carries the core warnings (R6).
- `apps/manager/tests/interface/requests-and-modals.test.tsx` — closing the plan of the pending request with source `app` discards it; the URL one does not; the one from a pending request that fails discards and the one from a click in the window does not (R21); the answer that arrives after closing does not reopen or replace another modal, and the error does not close someone else's modal; Esc or a click outside closes the loading plan (R3).
- `apps/manager/tests/interface/ux-audit.test.tsx` — the commands region in the Tab order with its name (R7); the plan with every item skipped says "Nada para instalar" (Nothing to install), with the note and a plain "Instalar" (Install) button disabled, in both languages (R10).
- No test: drawer and pack card warnings (R16, R17).
- `apps/manager/tests/interface/blocked-item.test.tsx` — R22: skipped with the reason in both languages; `apps/manager/tests/agent/install-plan.test.ts` — no step for a blocked item and the rest installs, the refusal of only blocked ids with and without the window key, with no job and no stored request, and no update step for a blocked item
- `apps/manager/tests/agent/connector-limits.test.ts` — the lists in the command and in the `fingerprint`, bad entries, a computer without limits, a stored request without them; `apps/manager/tests/interface/connector-limits.test.tsx` — the fields on Linux and the reason on Windows and Mac (R24)

## Known failures

None.
