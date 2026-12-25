# How a connector's command is read

> Status: ready · Area: core

## What it does

A connector is recognised by what its command runs, not by its name. One reader (`commandRuns`) takes every way to write a command to the packages, images, addresses and programs behind it, for the policy (`team-policy.md` R21), the link with the catalog (`catalog-format.md` R23) and the analysis.

## Rules

R1. Runners and containers: `npx`, `npm exec`, `pnpm dlx`, `pnpx`, `yarn dlx`, `bunx`, `uvx`, `uv tool run`, `uv run`, `pipx run`, `deno run`, `docker run` and `docker create` (`podman`, `nerdctl` and `container` too), with their options. The version, the case, the extension of the program on Windows, an npm alias, the registry's own file address and `docker://` or the port 443 in an image do not count. `node` on a file of a package's own folder (`node_modules/<package>/…`) runs that package.
R2. It looks inside what only starts another command: a shell text (`sh -c`, `cmd /c`, `powershell -Command`, with `{ }`, `if`, `!` and `"$@"`, and without its comments, which a `#` inside quotes does not start), `env`, `sudo`, `timeout`, `busybox`, `wsl`, `corepack`, `uv run`, `bun run`, `node …/npx-cli.js`, our own `sandbox`, a tool known to start what comes after `--` (`dotenv-cli`, `dotenvx`, `op run`, `doppler run`, `infisical run`, `mise`, `mcp-proxy`, `mcpo`), and a bridge (`mcp-remote`, `mcp-proxy`, `supergateway`), with the address it connects to or the command it starts.
R3. A false match is worse than a miss. The program that runs counts. A package that only comes along (`uvx --with <package> <tool>`, `uv run --with <package> mine.py`, `npx -p <package> node mine.js`) is a dependency of it, and counts only when the command, or the module of `python -m`, has the package's name; the repository it comes from still answers for its owner. With one package named by `npx -p` or `uvx --from`, a command of another name is taken as the package's, also behind `env` and `sh -c`; the program of a `node_modules/.bin` path counts only with the package's name. What comes after a script file or after the `--` of another program (a `-c`, a `/c`, a runner) belongs to it. The words after an image count only for a plain one (`node`, `python`, `alpine`, `oven/bun` and the like) or with `--entrypoint`: any other may have a start of its own, which gets them as arguments. Of a bridge, only the address it connects to counts, not one in another option.
R5. npm's options are read as npm reads them. One it does not know takes no value: `npx --foo bar <package>` runs `bar`, with the package as its argument. `npm exec` reads its options up to `--`, also after the package.
R4. What still gets through, because nothing certain in the command says it: a local copy of the program; a wrapper script; a tool that starts another command and is not in R2 (`direnv exec . npx …`, `volta run npx …`); what runs in an image that is not a plain one; several packages with a command, or a package with a module (`uvx --from <package> python -m other`) or a `.bin` path, that has none of their names; several packages with the command behind `env` or `sh -c`; a variable or `$(…)` in the command or in the address; an encoded command (`powershell -EncodedCommand`); a package set by an environment variable; a mirror of the registry or another host; and a fork published under another name.

## Files

- `packages/core/src/command-runs.ts` — `commandRuns`, `simpleCommands`, `runnerAt`, `containerRun` (R1 to R3)
- `packages/core/src/connector-items.ts` — `connectorItems`, which compares with the catalog

## Tests

- `packages/core/test/connector-items.test.ts` — each way to write a command, a person's own server, and what still gets through (R1 to R5)
- `packages/core/test/known-connectors.test.ts` — the connectors of the real catalog, in every shape (R1, R2)
