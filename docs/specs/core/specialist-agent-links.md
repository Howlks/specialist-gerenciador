# specialist-agent:// links

> Status: ready · Area: core

## What it does

Reads and builds the links that the site opens with one click. The system hands the link to the `specialist-agent link` command, which starts the agent if it is stopped and opens the manager on the plan or on the confirmation. Nothing runs without the user confirming in the window. The site side is in `docs/specs/site/one-click.md`.

## Rules

R1. Format: `specialist-agent://<ação>?ids=<alvo>,<alvo>`.
R2. Accepted actions: `instalar`, `remover`, `desligar`.
R3. Accepted targets: catalog item id (`^[a-z0-9][a-z0-9._-]{0,63}$`), `combo:<id do pack>` and an `SA-` code followed by 2 to 1800 `[A-Za-z0-9_-]` characters (the whole code has 5 to 1803).
R4. The whole link is rejected (`null`) when any part falls outside the allowlist.
R5. The spaces at the ends of the link are trimmed before anything else. After that, it rejects: more than 2048 characters; a space, control character, quotes, backtick, `<`, `>` or backslash in the raw text.
R6. Rejects: user, password, port or a `#` with content; a path other than empty or `/`; any parameter besides a single `ids`. Empty `@`, `:` and `#` pass, because `URL` reads them as empty.
R7. Rejects: no target, more than 60 targets (repeated ones count), or more than 200 items after expanding.
R8. Rejects: an id or pack outside the catalog; an `SA-` code that does not decode to any id or that has some id outside the catalog.
R9. `lerLink` returns `acao`, `alvos` and `ids`, without repeats. Ids and combos go into `alvos` in lowercase; the `SA-` code goes as it came. `ids` are the items the targets ask for.
R10. `montarLink` encodes each target with `encodeURIComponent` and joins them with commas.
R11. `caminhoDoPedido`: install becomes `/?instalar=<ids>`; with more than 30 ids it becomes `/?codigo=SA-...`. Remove and disable become `/?remover=` and `/?desligar=`.
R12. The `link` command accepts exactly one argument. Only the flags of every command pass: `--ajuda` (`-h`) shows the help and exits with 0; with `--versao` (`-v`) the link runs normally. Any other flag or extra argument exits with 1.
R13. The protocol registration is per user only: `HKCU\Software\Classes\specialist-agent` on Windows, the applet `Specialist Agent Link.app` in `~/.specialist-agent/agente` on Mac, `.desktop` with `xdg-mime` on Linux.
R14. Action, id and combo are case-insensitive. The code is case-sensitive: only uppercase `SA-` is valid, and `PLUG-` and `PAC-` are rejected.
R15. The value of `ids` is decoded (`%20` and `+` become spaces), split at the commas, and each part has the spaces at its ends trimmed. Empty parts (`a,,b`) are ignored.
R16. Valid link: shows the action and the ids in the terminal and calls `abrirEm` with the `caminhoDoPedido`. Invalid link: shows "Link inválido" and exits with 1.
R17. The registered command: on Windows `"<node>" "<carregador>" link "%1"`; on Mac the applet receives the link through `on open location` and passes `quoted form` to `link`; on Linux `Exec=... "link" %u`, with `%u` unquoted.
R18. On uninstall and with `--sem-protocolo`, the registration is removed: on Windows the HKCU key is deleted; on Mac `lsregister -u` and the applet is deleted; on Linux the `.desktop` is deleted and the scheme line is removed from `mimeapps.list`.
R19. On Mac, if `osacompile` fails, the install goes on without the link and warns that the links were not registered.

## Files

- `packages/core/src/link.ts:38` — `lerLink`
- `packages/core/src/link.ts:83` — `montarLink` and `caminhoDoPedido` (`:88`)
- `packages/cli/src/commands/link.ts:11` — the `link` command
- `packages/cli/src/args.ts:126` — `checkFlags`, which always accepts `ajuda` and `versao`
- `packages/cli/src/agente/sistemas.ts:14` — protocol key and command on Windows (lines 218 and 220)
- `packages/cli/src/agente/sistemas.ts:326` — Mac applet and Linux `.desktop` (line 385)
- `packages/cli/src/agente/instalacao.ts:198` — `registrarProtocolo` and `tirarProtocolo` (`:222`)

## Tests

- `packages/core/test/link.test.ts` — allowlist, limits, lowercase, codes, `PLUG-` rejected
- `packages/cli/test/protocolo.test.ts` — registration and removal per system, `osacompile` failure, `link` command with an extra argument and `--tudo`
- No test: spaces at the ends, empty `#`/`@`/`:`, `--ajuda` and `--versao` on `link`.

## Known failures

- `link <url> --versao` is not rejected: `checkFlags` accepts `versao` on every command (`packages/cli/src/args.ts:127`), although the comment says the link has no flags (`packages/cli/src/args.ts:74`). The flag is ignored and the link runs.
- The site does not generate a `desligar` link; the action only exists in the reader.
