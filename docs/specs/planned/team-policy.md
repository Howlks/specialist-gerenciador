# Team policy: allowlist, required item and audit

> Status: planned · Area: core

## What it does

A policy file, in the project repository or on the machine, says which catalog items and which owners are allowed, forbidden or required. The terminal, the MCP connector and the manager reject what the policy forbids and say why. A missing required item shows up in the `specialist-agent policy` report, without installing on its own. It is a team rule, not a barrier: whoever edits the file changes the policy, and it only tightens what already applies. This is the first slice. The log of who installed what and its export are left for another spec, after `manager/log.md` (see "Known failures").

## Rules

**The file**
R1. Two files apply together. The project one is `specialist-politica.json`: the terminal and the connector look for it in the working folder and the folders above, the first one found wins; the search stops at the folder that has `.git` (that folder is included) and never looks at the home folder. The machine one is `~/.specialist-agent/politica.json`. The agent only reads the machine one, and `SA_HOME` changes its folder (`manager/files-on-disk.md` R10). The files are read on every use, with no cache. A missing file means "no policy", not an error.
R2. Format: `{ "versao": 1, "permitidos": { "itens": [], "donos": [] }, "proibidos": { "itens": [], "donos": [] }, "obrigatorios": [] }`. `itens` and `obrigatorios` are catalog ids; `donos` are the start of `repo` (`dono/nome`), case-insensitive. Only `versao` is required. A missing `permitidos` does not restrict; with both lists empty, it allows nothing.
R3. An invalid policy lists all problems at once: not JSON or the top level is not an object; `versao` other than 1, higher ones included; an unknown key at any level (there is no field to skip a warning or a confirmation); a list that is not of strings; an id outside `^[a-z0-9][a-z0-9._-]{0,63}$`; an owner outside `^[a-z0-9][a-z0-9-]{0,38}$`; a repeated string in the same list; a required item outside the loaded catalog (the message suggests `--update`) or with a `kind` other than `skill`, `plugin`, `mod` and `mcp`; a required item that either of the two files rejects (R6). An id in `itens` outside the catalog is allowed, with a warning.
R4. An invalid policy, or a file that exists and cannot be read, is not ignored: nothing that installs, updates or enables a catalog item runs (R8 to R11), and the response carries the path and the problems. Only `specialist-agent policy` (R13) goes on, to show the error.
R5. The policy only tightens. An item in `permitidos` or in `obrigatorios` keeps the advanced-use warning and acceptance (`core/cli-install.md` R8, `manager/install-plan-and-advanced-use.md` R15), the window confirmation (`manager/window-confirmation.md` R1) and, after `security-phase-2.md` R13, the plan with no steps for a `bloqueado` item.

**Evaluate**
R6. Each file evaluates on its own, and the item is rejected if either rejects it: `proibido-item` (id in `proibidos.itens`), `proibido-dono` (owner in `proibidos.donos`) or `fora-da-lista` (there is a `permitidos` and the item is neither in `itens` nor has an owner in `donos`). Forbidden beats allowed. The first file that rejects, the project one before the machine one, is the one shown in the rejection.
R7. `buildPlan` gets the `politica` option; without it, nothing changes. With it, the plan carries `recusados` (`id`, `motivo`, `arquivo` and `por`, the item that pulled it in when it is a dependency), and the rejected item leaves `items` and produces no step. Dependencies and packs count: a request with a rejected item in the plan installs nothing, not even the other items. Changes `core/install-plan.md` R1.

**Where it applies**
R8. Terminal: `install`, and the `project` plan (`planned/more-ais-and-manifest.md` R19), with a rejected item does not print the plan. It prints "Recusados pela política" (id, reason in words, file and `por`) and "Nada foi instalado.", and exits with 1, also with `--dry-run` and `--yes`, without asking. An unknown target gives the error of `core/cli-install.md` R2 first. Changes R7 and R9 there.
R9. Connector: `install_plan` with a rejected item returns `refused` (`id`, `reason`, `file`, `via`) and empty `items`; `open_in_app` returns `sent: false` and `refused`, and sends nothing to the agent. An invalid policy returns `error` with the problems and `sent: false`. Changes `core/mcp-connector.md` R7 and R8.
R10. Agent: `plan` (read-only) also returns `recusados`. `install` with the key and a rejected item creates no job or pending request: it answers 403 `{ ok: false, erro: 'politica', recusados }`, without going into the log as "chamada falhou". Without the key, it follows `manager/window-confirmation.md` R3 and the window shows the rejected items in the plan.
R11. Agent: `update`, `rollback` and `toggle` to enable, for a catalog item the policy rejects, answer 403 `politica` with no job. `toggle` to disable and `remove` of a required item too, with reason `obrigatorio`. These stay as today: disabling and removing a forbidden item, updating and rolling back a required item. An installed thing without an `itemId` is not evaluated. The key check comes first, and `manager/window-confirmation.md` R9 still applies.
R12. Window: the plan lists each rejected item with reason, file and `por`, and the "Instalar" ("Install") button stays disabled while there is one. The 403 `politica` from `update`, `toggle`, `remove` and `rollback` shows the same list in a toast, without "Na fila" ("Queued"). Changes `manager/install-plan-and-advanced-use.md` R4 and R10.

**Check**
R13. `specialist-agent policy`, with no flag: with no file, it says "Sem política." and exits with 0. With a file, it shows each one (path and sha256 of the text read) and the lists, and exits with 1 if the policy is invalid (R3). It does not write, makes no network request and does not ask. Changes `core/cli-commands.md` R1.
R14. With a valid policy, it compares with the inventory and prints three lists. **Falta** (missing): a required item with no item with equal `catalogo` in Claude Code and without the folder, by the `falta` count of `planned/more-ais-and-manifest.md` R8; a `bloqueado` one (`security-phase-2.md` R13) comes out with that mark. **Desligado** (disabled): a required item that exists and is disabled or in the library. **Proibido instalado** (forbidden installed): a `catalogo` item rejected in any present AI. It exits with 1 if any list has an item. An item without `catalogo` is not evaluated; only the count "fora do catálogo: n" comes out.
R15. With a non-empty **Falta**, it ends with `specialist-agent install <ids>`, without the `bloqueado` one. The command never installs, enables, disables or removes: nothing changes without the user confirming in the usual plan.

## Files

- Built in two PRs: PR1 in the core and the terminal (R1 to R9, R13 to R15); PR2 in the agent and the window (R10 to R12).
- `packages/core/src/politica.ts` (new) — format, validation and evaluation (R2, R3, R6); pure, like `plan.ts`, which also runs in the browser
- `packages/core/src/node/politica.ts` (new) — finds and reads the files (R1, R4)
- `packages/core/src/plan.ts:213` — `PlanOptions.politica`; `:253` — `buildPlan` and `recusados` (R7); `:145` — `PlannedItem`
- `packages/cli/src/commands/install.ts:68` — calls `buildPlan` with the policy; `:85` — the rejection before printing the plan (R8)
- `packages/cli/src/commands/policy.ts` (new) — the command (R13 to R15); `packages/cli/src/args.ts:12` and `:15` — the command; `packages/cli/src/run.ts:56` — dispatch
- `packages/cli/src/mcp/tools.ts:276` — `install_plan`; `:301` — `open_in_app` (R9)
- `apps/manager/src/agent/ops.ts:57` — `installPlan` passes the policy (R7, R10); `apps/manager/src/agent/rpc.ts:106` — the check next to `inWindow`; `:134-178` — `plan`, `install`, `update`, `toggle`, `remove` and `rollback` (R10, R11)
- `apps/manager/src/agent/server.ts:320` — the 403 `politica` next to `confirmar`; `apps/manager/src/shared/types.ts:196` — `Plan` gets `recusados`
- `apps/manager/src/interface/src/features/plan/PlanModal.tsx:25` — rejected items and button; `apps/manager/src/interface/src/api/http.ts:110` — the 403 `politica` (R12)
- Specs that change with it: `core/cli-commands.md` R1, `core/cli-install.md` R7 and R9, `core/mcp-connector.md` R7 and R8, `core/install-plan.md` R1, `manager/install-plan-and-advanced-use.md` R4 and R10, `manager/window-confirmation.md`, `manager/files-on-disk.md` R1, `planned/advisor.md` R4 and R5 (`instalar` without rejected items)

## Tests

- **File and evaluation:** `packages/core/test/politica.test.ts` (new) — R2 to R7: one case per problem of R3 and all together in a single list; `proibido-item`, `proibido-dono` with uppercase, `fora-da-lista`, forbidden beats allowed; two files, with a conflict on a required item; a rejected dependency takes the whole request; `buildPlan` without `politica` equal to today's.
- **Find the file:** `packages/core/test/politica-arquivo.test.ts` (new), in the home of `packages/core/test/fake-home.ts` — R1 and R4: folder above, stop at `.git`, not looking at the home folder, missing, unreadable, and no cache between two reads.
- **Terminal and connector:** `packages/cli/test/policy.test.ts` (new), with a fake `executePlan` like `packages/cli/test/advanced.test.ts` — R8 and R9: exits with 1 and does not execute, with `--yes` and `--dry-run`; invalid policy; `open_in_app` does not call `pedir`.
- **Agent and window:** `apps/manager/tests/agent/confirmation.test.ts` — R10 and R11: with the key, 403 `politica` with no job or request; without the key, pending request; `remove` of a required item rejected. `apps/manager/tests/interface/requests.test.tsx` — R12: rejected items in the plan and disabled button.
- **Check:** `packages/cli/test/policy.test.ts` (new) — R13 to R15 in the fake home: the three lists, `snapshot` the same before and after, exit 0 and 1, "fora do catálogo: n".

## Known failures

- Nothing filters the catalog: `buildPlan` builds a plan for any id (`packages/core/src/plan.ts:253`), the agent installs with the key (`apps/manager/src/agent/rpc.ts:118`) and `open_in_app` sends any id (`packages/cli/src/mcp/tools.ts:291`).
- The controller does not read a policy: `profilePlan` ([specialist-context controller.ts](https://github.com/Howlks/specialist-agent/blob/v2.0.0/src/core/node/controller/controller.ts)) and `devolver` ([specialist-context controller.ts](https://github.com/Howlks/specialist-agent/blob/v2.0.0/src/core/node/controller/controller.ts)) enable a forbidden item, and `guardar` ([specialist-context controller.ts](https://github.com/Howlks/specialist-agent/blob/v2.0.0/src/core/node/controller/controller.ts)) and the profile stash a required item. The `fixos` are raw strings (`core/controller-profiles.md`, Known failures).
- The agent only receives ids: `/api/request` does not carry the project folder (`apps/manager/src/agent/server.ts:383`), so the project policy does not apply in the window.
- The owner comes from `repo`, but seven items install from another repository (`security-phase-2.md`, Known failures) and `repo` and `skilldir` clone `i.url` (`packages/core/src/plan.ts:125`, `:135`): `donos` may not be the real source's owner.
- The only history of what was installed is the `tarefa` line of each job in the agent log (`manager/log.md` R8), which rotates at 1 MB, and `agent uninstall --all-data` deletes `~/.specialist-agent` (`packages/cli/src/agent/installation.ts:580`).
- Outside this spec: the project policy in the window. The agent only reads the machine one (R1); carrying the project folder in `/api/request` (`open` and `open_in_app`) so the agent reads the file there needs a request that carries an outside path, and is left for its own spec, not written yet, after `planned/profiles-screen.md`, owner of the profile `/api/request`.
- Outside this spec: the context controller obeying the policy (a forbidden item is not enabled nor restored from the library; a required item is not stashed nor included in `library store --all`). Its own spec, not written yet, on `core/controller-profiles.md`; until then `profile pin <ids>` covers the required item.
- Outside this spec: the audit (who installed what), in its own spec after `manager/log.md`, which starts carrying the request source in the `tarefa` line. Already decided: a separate `auditoria.jsonl` file, append-only and never rotated; the "who" is the system user, written only on the computer and only with logging enabled in Settings, off by default; the terminal's `install` writes directly, with the source `manager/log.md` defines; merging the logs is by export (`audit --format json|csv`, which only prints) that each person hands over, with no server or Drive.
- Outside this spec: the real owner of the item's source (R2 uses the start of `repo`). Switching to the owner of `i.url` for `repo` and `skilldir` items depends on `planned/security-phase-2.md` pinning where each item is installed from.
