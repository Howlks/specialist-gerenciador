# Sandboxed MCP connector

> Status: planned · Area: core

## What it does

The user installs an MCP connector from the catalog with limits they choose: no network or only the addresses on the list, only the folders they name and without the session's environment variables. The command `install <id> --sandbox` registers the connector in Claude Code behind a launcher, `specialist-agent sandbox`, which starts the program within those limits. The plan shows the limits before the question. It works on Mac and Linux, only from the terminal, and only for `npx` connectors. On Windows the plan refuses sandboxing. Today nothing limits a connector: it runs with everything the AI that opened it has (see "Known failures").

## Rules

**Limits**
R1. The limits are `rede`, `pastas` and `env`, three lists. An empty or missing list is the most closed: no network, no folder, no variable beyond the basic list (R7). Nothing opens on its own.
R2. `rede`: each destination is `host` or `host:porta`. `host` is a name with letters, digits, dot and hyphen, or `localhost`; `porta` goes from 1 to 65535 and, without it, any port of that host is allowed. `localhost` covers `127.0.0.1` and `::1`, and loopback only opens when the list has it. A scheme (`https://`), path, `*` and IP number are rejected.
R3. `pastas`: a path that exists and is a folder; `~` becomes the home folder. The path counts after resolving symbolic links. A disk root, the home folder and a path with a comma are rejected. Inside the folder and its children, the connector reads and writes.
R4. `env`: names that match `^[A-Za-z_][A-Za-z0-9_]*$`. The value is copied from the environment the launcher received; a name that does not exist there is left out, without becoming an empty variable.
R5. An invalid limit is a usage error (`cli-commands.md` R9): it lists all problems at once, exits with 1, nothing runs and nothing changes.

**Launcher**
R6. `specialist-agent sandbox [--network <list>] [--folder <list>] [--env <list>] -- <command> [arguments]`. The lists are comma-separated; the flags with a value follow `cli-commands.md` R3, and `--` ends the flags as in R13 there. With no command after `--`, it is a usage error. Changes `cli-commands.md` R1.
R7. The program receives only these variables: `PATH` (the launcher's), `LANG`, `HOME` and `TMPDIR` (both point to its temporary folder, R10), `npm_config_cache` (R20), `npm_config_offline=true`, the proxy ones (R19) and those from R4. No other launcher variable reaches it or the processes it opens.
R8. The program's stdin and stdout are connected directly to the launcher's, for MCP over stdio (`mcp-connector.md` R1). The launcher only writes to stderr and exits with the program's code. When stdin closes or the launcher receives a termination signal, the program and its children die.
R9. Network: the program and its children only connect to the destinations in `rede`. For any other destination the connection fails inside the program. With an empty list, every connection fails, loopback included. With a non-empty list, the only destination the system lets the program open is the launcher's proxy (R19).
R10. Folders: the program only reads and writes inside the listed folders, Specialist's cache folder (R20) and a temporary folder of its own; it reads, without writing, the folders in R21. Opening any other file fails, `~/.claude.json` and `~/.ssh` included. The working folder is the first folder on the list; with no list, it is its temporary folder, deleted on exit.
R11. Fail closed: if the system does not have the sandboxing mechanism, or the mechanism cannot apply one of the three limits, the launcher does not start the program, states the cause on stderr and exits with 1. It never starts with fewer limits than requested.

**Plan and terminal**
R12. `buildPlan` gets the option `isolar: Limites | null`; without it the plan is the same as today. With it, in an item of `kind` `mcp` whose step is `claude mcp add ... -- <comando>`, the command becomes `claude mcp add ... -- npx -y specialist-agent sandbox <options> -- <command>`, only with the flags of non-empty limits and with double quotes around a path that has a space. The limits stay in those arguments, in the AI's file, and the inventory shows them (`packages/core/src/node/controlador/adaptador.ts:211`); nothing stays in a Specialist file. On Windows, `winMcp` puts `cmd /c` on the first `npx` (`install-plan.md` R12). Changes `install-plan.md` R1, which gets `limites` on each item, and R5.
R13. With `isolar`, a remote connector (`--transport`, or an address in place of the command) comes out `skip` with the reason "conector remoto: não dá para isolar": the AI talks directly to the address and there is no local process. An item that is not an MCP connector (skill, plugin, program) stays unchanged. Changes `install-plan.md` R3.
R14. `PlanOptions` gets `podeIsolar`, `true`, `false` or `null`, like `hasPrereq` (`install-plan.md` R16). `install` computes it with `isolamentoDisponivel` (R18); on Windows, on Mac without `sandbox-exec` and on Linux without `bwrap` it gives `false`. `false`: every connector with `isolar` comes out `skip` with the reason "este sistema não tem isolamento" and the plan gets a warning. `null` (simulation with `--os`, or without the option): the plan comes out with the limits and the warning "não conferi se este sistema isola".
R15. Before "Comandos, na ordem" and before any question (`cli-install.md` R7), the terminal prints the "Limites" block: one line per sandboxed connector, with `rede`, `pastas` and `variáveis` and the word "nenhuma" on each empty list, and the line "Sem limites" with the name of each item that is not a connector. The block also comes out with `--yes` and with `--dry-run`. Nothing changes on disk without the `s` (`cli-install.md` R10); with no window open, the terminal is what asks.
R16. `--sandbox` is a flag of `install`; `--network`, `--folder` and `--env` work in `install` with `--sandbox` and in `sandbox`, and without `--sandbox` in `install` they are a usage error. `--sandbox` with `--ai cursor` or `--ai codex` (`planned/manage-cursor-and-codex.md` R16) is too: sandboxing only covers Claude Code. `--sandbox` alone sandboxes at the most closed level (R1). No `claude mcp add` or `npm cache add` runs before the `s` of `cli-install.md` R10 or `--yes`. Changes `cli-commands.md` R1, R3 and R14.
R17. Specialist's MCP connector and the agent do not accept limits: `install_plan` and `open_in_app` get no limit parameter, and the manager's request still carries only ids (`manager/window-confirmation.md` R16). No AI chooses or loosens a limit.

**Mechanism**
R18. Mechanism, chosen by the system and without Docker: on Mac, `sandbox-exec` with a profile generated at each start; on Linux, `bwrap` (bubblewrap) on the `PATH`, with `--unshare-all` and the folders bound only as R10 says; on Windows, none: `isolamentoDisponivel` returns `{ ok: false, motivo }` and `sandbox` exits with 1 (R11). On Linux, `rede` with a destination on the list is a usage error (R5), because only the empty list (no network) has a mechanism there; on Mac the non-empty list works. `SA_ISOLAMENTO=exigir` turns, in the tests, "skip without mechanism" into a failure.
R19. Proxy (Mac only, with non-empty `rede`): the launcher opens an HTTP `CONNECT` proxy on `127.0.0.1`, on a random free port, and it is the only one that accepts the program. It passes the request if `host:porta` is on the list (R2); it rejects the rest with 403. The proxy resolves the name itself and rejects a loopback, local network or `link-local` address when the host is not `localhost`. A program that ignores `HTTP_PROXY`/`HTTPS_PROXY` (both, in upper and lower case, with an empty `NO_PROXY`) has no network. The proxy does not record destinations or addresses; it only writes the rejection to stderr, with the host.
R20. Package: with `isolar`, the connector `npx -y <pacote>@<versão exata> ...` (`planned/security-phase-2.md` R4) gets, before `claude mcp add`, the step `npm cache add <pacote>@<versão> --cache ~/.specialist-agent/conectores/cache`, with network and outside the sandbox. The program runs with `npm_config_cache` in that folder and `npm_config_offline=true`, and `npx` downloads nothing. Without an exact version the item comes out `skip`, with the reason "isolar pede versão exata"; a command that is not `npx` (`uvx`, `uv tool`) comes out `skip` with "isolar só cobre npx".
R21. System reads, read-only, per system: on Mac, `/usr`, `/bin`, `/System`, `/Library`, `/private/etc`, `/dev`; on Linux, `/usr`, `/bin`, `/lib`, `/lib64`, `/etc/ssl`, `/etc/resolv.conf`, `/dev`, `/proc`. On both, the folder of the launcher's `node` (`process.execPath`) and each `PATH` folder that exists, except the root and the home folder.

## Files

- `packages/core/src/isolamento.ts` (new) — `Limites` type, validation of R1 to R5 and of R18 (network list on Linux) and building the flags of R12; no disk access, because the plan runs in the browser
- `packages/core/src/node/isolamento.ts` (new) — checks existing folder, links and root (R3)
- `packages/core/src/plan.ts:91` — `case 'cmd'` wraps `claude mcp add` and adds the step of R20 (R12, R13); `:145` — `PlannedItem` gets `limites`; `:213` — `PlanOptions` gets `isolar` and `podeIsolar` (R14)
- `packages/cli/src/commands/sandbox.ts` (new) — the launcher (R6 to R11)
- `packages/cli/src/isolamento/` (new) — `macos.ts` (`sandbox-exec` profile), `linux.ts` (`bwrap` arguments), `proxy.ts` (R19), `disponivel.ts` (R14, R18)
- `packages/cli/src/args.ts:12`, `:25`, `:76`, `:86` — command, alias `isolate`, flags with a value and flags per command; `packages/cli/src/run.ts:78` — routes the command
- `packages/cli/src/commands/install.ts:60` — reads the flags and builds `isolar` and `podeIsolar`; `packages/cli/src/install/print.ts:68` — "Limites" block (R15)
- `.github/workflows/isolamento.yml` (new) — the per-system tests, on `ubuntu-latest` (with the tweak that allows user namespaces without an AppArmor profile), `macos-latest` and `windows-latest`

## Tests

- **Limits:** `packages/core/test/isolamento.test.ts` (new) — one case per rejection in R2 to R4 (`https://x.com`, `*.x.com`, `1.2.3.4`, port 0 and 65536, folder that does not exist, root, home folder, comma, `1A`), all together in a single list (R5) and `rede` with a destination on Linux (R18).
- **Launcher:** `packages/cli/test/sandbox.test.ts` (new), with a fake sandbox and a Node program that prints the environment — the session's `SEGREDO` does not arrive; only the variables of R7 and those of `env` arrive; a missing name does not become a variable; stdout carries only the program's output; the exit code passes through; closing stdin kills the program; an unavailable sandbox exits with 1 without starting the program (R6 to R8, R11).
- **Proxy:** `packages/cli/test/sandbox-proxy.test.ts` (new) — `CONNECT` passes for a listed `host:porta` and gives 403 for another port and another host; a host that resolves to loopback or local network is rejected, a listed `localhost` is not; nothing is written to disk (R19).
- **Mechanism:** `packages/cli/test/sandbox-system.test.ts` (new), with the real mechanism and `SA_ISOLAMENTO=exigir` — on Mac, the program connects through the proxy to the listed `localhost:<porta>` and not to another port; on Mac and Linux, with no list, it connects to none; it reads and writes in the listed folder and not outside it, not even through a symbolic link; `npx` starts without network after `npm cache add`; on Windows, `sandbox` exits with 1 (R9, R10, R18, R20). An off-machine name has no automated test.
- **Plan:** `packages/core/test/core.test.ts` — changes: with `isolar`, the step of an `npx` connector with an exact version and the `npm cache add` before it (with `cmd /c` on Windows and quotes around a path with a space), `npx` without a version and `uvx` as `skip`, remote `skip`, skill unchanged, `podeIsolar` false and `null`; without `isolar` the plan is today's (R12 to R14, R20).
- **Terminal:** `packages/cli/test/cli.test.ts` — the "Limites" block comes out before "Comandos" and with `--dry-run` and `--yes`; `--network` without `--sandbox` exits with 1; an answer other than `s` leaves the home unchanged (`snapshot`); the schema of `install_plan` and of `open_in_app` carries no limit (R15 to R17).

## Known failures

- No code sandboxes: the catalog command becomes `claude mcp add --scope user <nome> -- npx -y <pacote>` (`packages/core/src/plan.ts:87`, `:92`), and the program inherits the variables, network and folders of the AI that opens it.
- Measurement opens the connector without limits and with the whole environment (`packages/core/src/node/controlador/medir.ts:16-17`).
- The catalog does not pin versions (`data/catalogo.json:597`, `:3080`): until `planned/security-phase-2.md` R4 applies, R20 leaves every catalog connector as `skip`.
- The manager builds the plan with ids only (`apps/manager/src/agent/ops.ts:59`): from the window and from the MCP connector, the connector goes in without limits.
- The catalog only registers connectors in Claude Code (`claude mcp add`); Cursor and Codex do not have that path (`packages/core/src/plan.ts:92`).
- `remnux` asks a Docker container to do the work (`data/catalogo.json:7492`): the limit applies to the connector process, not to the container.
- The launcher arrives through `npx -y specialist-agent`, without a pinned version, like today's connector (`packages/core/src/controlador/roteador.ts:27`).
- suspected: `npx --offline` starts only with the `npm cache add` done beforehand, and the Ubuntu runner's `bwrap` may deny user namespaces without the AppArmor tweak; the "Mechanism" test decides, and if it fails, rule R20 or R18 changes before building.
- Outside this spec: choosing the limits in the window, with `pickFolder` and the plan modal, and carrying them in the MCP connector's request (`manager/window-confirmation.md` R16 and `manager/install-plan-and-advanced-use.md`).
- Outside this spec: sandboxing a connector that is already registered, in Claude Code, Cursor and Codex (`core/controller-library.md` R16 and R17, `planned/manage-cursor-and-codex.md`).
- Outside this spec: measurement going through the launcher (`core/controller-cost-measurement.md`).
- Outside this spec: a connector that comes inside a plugin (`core/plugin-and-marketplace.md`).
- Outside this spec: sandboxing on Windows (AppContainer or restricted token, with a native helper program), network with a destination list on Linux (a bridge between `bwrap` and the proxy), `uvx`, read-only folder, name wildcards and limits suggested by the catalog per item; no owning spec yet.
