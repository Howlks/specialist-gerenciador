# How a connector's command is read

> Status: ready · Area: core

## What it does

A connector is recognised by what its command runs, not by its name. One reader (`commandRuns`) takes every way to write a command to the packages, images, addresses and programs behind it, for the policy (`team-policy.md` R21), the link with the catalog (`catalog-format.md` R23) and the analysis.

## Rules

R1. Runners and containers: `npx`, `npm exec`, `pnpm dlx`, `pnpx`, `yarn dlx`, `bunx`, `uvx`, `uv tool run`, `uv run`, `pipx run`, `deno run`, `docker run` and `docker create` (`podman` and `nerdctl` too), with their options. The version, the case, the extension of the program on Windows, an npm alias, the registry's own file address and `docker://` or `:443` in an image do not count. `node` on a file of a package's own folder (`node_modules/<package>/…`) runs that package.
R2. It looks inside what only starts another command: a shell text (`sh -c`, `cmd /c`, `powershell -Command`, with `{ }`, `if`, `!` and `"$@"`), `env`, `sudo`, `timeout`, `busybox`, `wsl`, `corepack`, `uv run`, `bun run`, `node …/npx-cli.js`, our own `sandbox`, any tool with a runner, a container or a shell after `--` (`dotenv-cli -- npx …`), and a bridge (`mcp-remote`, `mcp-proxy`, `supergateway`), with the address it connects to or the command it starts.
R3. A false match is worse than a miss. A package that only comes along (`uvx --with <package> <tool>`, `uv run --with <package> mine.py`) is a dependency of what runs, and does not make it that item; the repository it comes from still answers for its owner. A `-c` after a script file belongs to the script. A package a container downloads counts, whatever the image is: `docker run <image> npx <package>` runs it unless the image has an entry point of its own, which the line does not say.
R4. What still gets through, because nothing certain in the command says it: a local copy of the program; a wrapper script; a tool that starts another command with no `--` (`direnv exec . npx …`, `volta run npx …`); a variable or `$(…)` in the command or in the address; an encoded command (`powershell -EncodedCommand`); a package set by an environment variable; a mirror of the registry or another host; an option `npx` does not know, with its value apart; and a fork published under another name.

## Files

- `packages/core/src/command-runs.ts` — `commandRuns`, `simpleCommands`, `runnerAt`, `containerRun` (R1 to R3)
- `packages/core/src/connector-items.ts` — `connectorItems`, which compares with the catalog

## Tests

- `packages/core/test/connector-items.test.ts` — each way to write a command, a person's own server, and what still gets through (R1 to R4)
- `packages/core/test/known-connectors.test.ts` — the connectors of the real catalog, in every shape (R1, R2)
