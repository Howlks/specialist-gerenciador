# Sandboxed MCP connector

> Status: ready · Area: core

## What it does

On Linux, the user installs an MCP connector from the catalog with limits they choose: no network or only the addresses on the list, only the folders they name and only the variables they name. `install <id> --sandbox` registers the connector in Claude Code behind a launcher, `specialist-agent sandbox`, which starts the program within those limits or does not start it. The plan shows the limits before the question. It works from the terminal and from the manager's install window, for `npx` connectors, with bubblewrap installed. Windows and Mac refuse. Without `--sandbox`, nothing limits a connector: it runs with everything the AI that opened it has.

## Rules

**Limits**
R1. Three lists: `network`, `folders` and `env`. An empty or missing one is the most closed: no network, no folder of the user, no variable beyond the basic ones (R7). Nothing opens on its own.
R2. `network`: each entry is `host` or `host:port`. A host has letters, digits, dot and hyphen, and its last label has a letter and no `0x` (the system reads `127.1` as an address). The port goes from 1 to 65535; without it, any port of that host. `localhost` needs a port, because every local program answers there. A scheme, path, `*` and IP number are refused.
R3. `folders`: an existing folder; `~` is the home folder. Links are resolved and the real path is what counts. Refused: the disk root, the home folder or one that contains it, `/proc`, `/sys`, `/dev`, `/run`, `/etc`, `/boot` and what is inside them, `/tmp` and `/var/tmp` themselves, a path with a comma or that ends in a space (the launcher would read back another one), and a folder that contains or is inside something that holds or applies the limits: `~/.specialist-agent`, the settings of the AIs (`CLAUDE_CONFIG_DIR` included), `bwrap`, `node` and the launcher. The connector reads and writes in the folder and its children.
R4. `env`: names that match `^[A-Za-z_][A-Za-z0-9_]*$`. The value comes from the launcher's environment; a name missing there stays out. The names the launcher sets (R7, R19) and `LD_*` are refused.
R5. Invalid limits are a usage error (`cli-commands.md` R9): all the problems at once, exit 1, nothing runs.

**Launcher**
R6. `specialist-agent sandbox [--network <list>] [--folder <list>] [--env <list>] -- <command> [arguments]`. The lists are comma-separated. Without a command it is a usage error.
R7. The program receives only `PATH` (its package, `node`, `/usr/local/bin`, `/usr/bin`, `/bin`), `LANG`, `HOME` and `TMPDIR` (temporary, R10), `PWD`, the proxy ones (R19) and those of R4. The values never go in a command line, which any user of the computer can read.
R8. The launcher passes stdin on and leaves stdout to the program; it writes only to stderr, and exits with the program's code. The program and all its children, detached ones too, end when the program ends, 3 seconds after stdin closes, or when the launcher gets `SIGTERM`, `SIGINT`, `SIGHUP` or is killed.
R9. With an empty `network`, no connection leaves the sandbox: not to the internet, to `127.0.0.1` of the computer nor to a Unix socket outside the folders. With a list, the only way out is the proxy (R19).
R10. Files: read and write in the listed folders and in a temporary folder in memory, which goes away at the end; read-only in R21; everything else does not exist there. The working folder is the first listed one, or the temporary one.
R11. Fail closed: when a limit cannot be applied, the program does not start, stderr says why and the exit is 1. It never starts with fewer limits, nor with a warning.

R23. The team policy is read before anything else, on every system: a connector it forbids does not start, and stderr says which rule and which file (`team-policy.md` R20).

**Plan and terminal**
R12. `buildPlan` takes `sandbox` (`limits`, `can`, `launcher`). A line `claude mcp add ... -- npx [-y] <package>@<exact version> ...` becomes `mkdir`, the download of R20 and `claude mcp add ... -- npx -y specialist-agent@<this version> sandbox <options> -- <command>`, run without a shell. The item gets `limits`. A variable the line sets with `--env` stays on the line, and its name joins the `env` list of the limits.
R13. With `sandbox`, a connector that cannot be limited is `skip`, never installed open: remote, another shape of command, a plugin, `uvx`, manual steps, or Cursor and Codex. So is one whose name Claude Code already has (`registered`): `claude mcp add` refuses it, and it would keep running open. An item that is not a connector stays as it is, except a dependency that only skipped connectors asked for ([install-plan.md](install-plan.md) R29).
R14. `can` false (R18), and any system that is not Linux: every connector is `skip` with "this system has no sandbox", and the block of R15 says the cause. `can` null (`--os linux` from another system): the plan shows the limits and says it did not check.
R15. Before "Commands, in order" and the question, the terminal prints "Limits": per connector, `network`, `folders` and `variables`, with "none" on an empty list; then "No limits" with the other items. Also with `--yes` and `--dry-run`.
R16. `--network`, `--folder` and `--env` in `install` without `--sandbox` are a usage error, and so is `--sandbox` with `--ai cursor` or `codex`.
R17. No AI chooses or loosens a limit: the MCP connector's tools and a request to the manager carry none (`manager/window-confirmation.md` R16). In the manager the person types them in the install window (`manager/install-plan-and-advanced-use.md` R24).

**Mechanism**
R18. Linux, x64 or arm64, with `bwrap` on the `PATH`. Before every start, and before the plan, a trial runs with the same arguments and tries to read and write outside, to connect to the computer's `127.0.0.1`, to share a namespace and to see another variable. Any success, or an error of `bwrap`, refuses. Windows has no such tool. On Mac, `sandbox-exec` is marked DEPRECATED in its own manual, so the launcher refuses there.
R19. Proxy, with a non-empty `network`: the launcher listens on a Unix socket, the only thing it lends to the sandbox, and a bridge inside gives the program `HTTP_PROXY`, `HTTPS_PROXY` and `ALL_PROXY`. It takes `CONNECT` and `http://` requests for a host and port on the list, and answers 403 to the rest. It resolves the name itself, refuses a private or local address unless the host is `localhost` (a listed name that resolves to this computer gains nothing), and connects to the address it checked. A request to the literal `127.0.0.1` or `[::1]` counts as `localhost`: it passes only when `localhost` is listed with that port, and goes to that address. Any other IP, and any other way to write these two (`127.1`, decimal, hex, mapped IPv6, `127.0.0.2`), is refused, read as the program wrote it. A program that ignores these variables has no network. Each refused host goes once to stderr; nothing is written to disk.
R20. Package: before registering, `npm install --prefix ~/.specialist-agent/connectors/<package>@<version> --ignore-scripts` downloads it outside the sandbox. An install script would run with no limit, so none runs. The launcher runs the program from that folder, read-only and without `npx` or `npm`; when it is missing, it refuses and shows the command.
R21. Read-only: `/usr` and the system links into it, the library and time zone files of `/etc` that they need, the `node` file and the package. `/proc` and `/dev` are new ones.
R22. A `seccomp` filter makes `add_key`, `request_key` and `keyctl` fail, and `/proc/keys` does not open: no namespace covers the kernel's keyring.

## Files

- `packages/core/src/sandbox.ts` — lists, `npx` line, options, `limitKind` and the text of each problem; no disk access
- `packages/core/src/node/sandbox.ts` — `checkLimits`, folders and live sockets
- `packages/core/src/node/sandbox-linux.ts` — `bwrap` arguments, environment, filter; `packages/core/src/node/sandbox-ready.ts` — the trial and the protected paths, for the terminal and the manager
- `packages/core/src/plan.ts` — `PlanSandbox`, `sandboxSteps`
- `packages/cli/src/commands/sandbox.ts` — the launcher
- `packages/cli/src/sandbox/` — `proxy.ts` (proxy and bridge), `ready.ts` and `limits.ts` (the core's answers in the language of the terminal)
- `packages/cli/src/commands/install.ts`, `packages/cli/src/install/print.ts` — flags and the "Limits" block
- `.github/workflows/validar.yml` — `SA_ISOLATION: require` on Ubuntu, where a skip of the real tests becomes a failure

## Tests

- `packages/core/test/sandbox.test.ts` — each refusal of R2 to R4, the sockets, the `npx` line and the plan (R12 to R14)
- `packages/cli/test/sandbox.test.ts` — refusal on Windows and Mac, arguments, filter, "Limits" block, usage errors, private addresses
- `packages/cli/test/sandbox-system.test.ts` — the real sandbox on Linux. What it tries, and must fail:
  - **Network:** `127.0.0.1`, `::1`, an internet address, a name, a named and an abstract Unix socket, from the program and from a child. With a list: another port, addresses written as `127.1`, decimal or `0x7f.1`, `localhost.`, `user@host`, through the bridge and straight to the socket; a false `Host`; two requests in one connection; swapping the socket.
  - **Folders:** direct, `..`, an existing and a new link, a hard link, `/proc/1/root`, a child, unmounting and remounting in a nested namespace, the package and `node` files; a listed folder swapped for a link.
  - **Variables:** `environ` and command lines of every visible process, a child, `ps` outside; a file the launcher had open; the session's keyring.
  - **Children:** detached, in its own session and ignoring signals, in the four endings of R8.
  - **Mechanism:** no `bwrap`, one that fails, one that applies nothing and one that keeps the network.
- By hand, on 2026-12-25 on a GitHub Ubuntu runner: `comfyui-mcp@0.52.206` prepared as in R20, against a false ComfyUI on `localhost:8188`. With that address listed it read the status and the queue and sent a workflow, with the same requests as outside the sandbox; its call to `registry.npmjs.org` was refused. With another port listed, or no network, nothing reached the server. Not covered: a real ComfyUI, a model download, and its WebSocket, which it did not open.

## Known failures

- The list checks the name asked of the proxy, not what goes inside the encrypted connection: a server that answers for several names can deliver another one. Data can also leave through any listed address.
- What the connector writes in a listed folder can run later outside the sandbox, when the user or an AI opens it: a project's `.git/hooks`, `.claude` or `package.json`.
- A program that opens a Unix socket inside a listed folder after the start becomes reachable: the check of live sockets runs only at the start.
- Between the check of a folder and its opening there is a moment in which another program of the same user could swap it.
- There is no limit of memory, processor or disk, and the protection is the kernel's: a flaw in it opens the sandbox.
- A package that needs an install script, a browser or a program outside `/usr` does not work inside.
- bubblewrap does not come with every system: Ubuntu Desktop has it, Ubuntu Server does not. On Ubuntu 24.04, AppArmor blocks it without a profile, and the launcher refuses (the trial of R18).
- The registered version of the launcher stays until the connector is installed again, and the downloaded package stays in `~/.specialist-agent/connectors` after the connector is removed.
- The dependencies of the package are chosen by npm at the download: only the package has an exact version.
- Measurement opens the connector as registered.
- Outside this spec, with no owning spec yet: Windows and Mac, `uvx`, read-only folders, a connector that is already registered or comes in a plugin.
