# specialist-agent:// links

> Status: ready · Area: core

## What it does

Reads and builds the links that the site opens with one click. The system hands the link to the `specialist-agent link` command, which starts the agent if it is stopped and opens the manager on the plan or on the confirmation. Nothing runs without the user confirming in the window. The site side is in `docs/specs/site/one-click.md`. The site generates `install` and `remove` links (for now under their 3.2.0 names, `site/one-click.md` R2); `disable` is accepted for other callers.

## Rules

R1. Format: `specialist-agent://<action>?ids=<target>,<target>`.
R2. Accepted actions: `install`, `remove`, `disable`. The 3.2.0 names `instalar`, `remover` and `desligar` are read as them, with the same rules, from one table in `packages/core/src/link.ts` (`LEGACY_LINK_ACTIONS`), the only source file that names them (`docs/specs/planned/english-names.md`, P2). A 3.2.0 agent reads only those names, so `buildLink` writes them when asked for (`legacy`), and the site does (R20).
R3. Accepted targets: catalog item id (`^[a-z0-9][a-z0-9._-]{0,63}$`), `combo:<pack id>` and an `SA-` code followed by 2 to 1800 `[A-Za-z0-9_-]` characters (the whole code has 5 to 1803).
R4. The whole link is rejected (`null`) when any part falls outside the allowlist.
R5. The spaces at the ends of the link are trimmed before anything else. After that, it rejects: more than 2048 characters; a space, control character, quotes, backtick, `<`, `>` or backslash in the raw text.
R6. Rejects: user, password, port or a `#` with content; a path other than empty or `/`; any parameter besides a single `ids`. Empty `@`, `:` and `#` pass, because `URL` reads them as empty.
R7. Rejects: no target, more than 60 targets (repeated ones count), or more than 200 items after expanding.
R8. Rejects: an id or pack outside the catalog; an `SA-` code that does not decode to any id or that has some id outside the catalog.
R9. `readLink` returns `action` (always the English name), `targets` and `ids`, without repeats. Ids and combos go into `targets` in lowercase; the `SA-` code goes as it came. `ids` are the items the targets ask for.
R10. `buildLink` encodes each target with `encodeURIComponent` and joins them with commas.
R11. `requestPath`: install becomes `/?install=<ids>`; with more than 30 ids it becomes `/?code=SA-...`. Remove and disable become `/?remove=` and `/?disable=`. The names come from `packages/core/src/window-parameters.ts`, which writes the 3.2.0 ones (`instalar`, `codigo`, `remover`, `desligar`) until the cutover of `docs/specs/planned/english-names.md` R11.
R12. The `link` command accepts exactly one argument. Only the flags of every command pass: `--help` (`-h`) shows the help and exits with 0; with `--version` (`-v`) only the version shows and the link does not run (`packages/cli/src/run.ts:115`). Any other flag or extra argument exits with 1.
R13. The protocol registration is per user only: `HKCU\Software\Classes\specialist-agent` on Windows, the applet `Specialist Agent Link.app` in `~/.specialist-agent/agente` on Mac, `.desktop` with `xdg-mime` on Linux.
R14. Action, id and combo are case-insensitive. The code is case-sensitive: only uppercase `SA-` is valid, and `PLUG-` and `PAC-` are rejected.
R15. The value of `ids` is decoded (`%20` and `+` become spaces), split at the commas, and each part has the spaces at its ends trimmed. Empty parts (`a,,b`) are ignored.
R16. Valid link: shows the action and the ids in the terminal and calls `openAt` with the `requestPath`. Invalid link: shows "Link inválido" and exits with 1.
R17. The registered command: on Windows `"<node>" "<carregador>" link "%1"`; on Mac the applet receives the link through `on open location` and passes `quoted form` to `link`; on Linux `Exec=... "link" %u`, with `%u` unquoted.
R18. On uninstall and with `--no-protocol`, the registration is removed: on Windows the HKCU key is deleted; on Mac `lsregister -u` and the applet is deleted; on Linux the `.desktop` is deleted and the scheme line is removed from `mimeapps.list`.
R19. On Mac, if `osacompile` fails, the install goes on without the link and warns that the links were not registered.
R20. Every agent from this version on reads both names of each action. A link with an English action reaches a 3.2.0 agent as an invalid link: it shows nothing and the site still counts the click as opened (`site/one-click.md` R6), so whoever writes links for others keeps the 3.2.0 names until the cutover the plan names.

## Files

- `packages/core/src/link.ts:14` — `LINK_ACTIONS`; `:23` — `LEGACY_LINK_ACTIONS` (R2)
- `packages/core/src/link.ts:47` — `readLink`
- `packages/core/src/link.ts:96` — `buildLink` and `requestPath` (`:102`)
- `packages/cli/src/commands/link.ts:11` — the `link` command
- `packages/cli/src/args.ts:147` — `checkFlags`, which always accepts `--help` and `--version`
- `packages/cli/src/agent/systems.ts:14` — protocol key and command on Windows (lines 218 and 220)
- `packages/cli/src/agent/systems.ts:344` — Mac applet and Linux `.desktop` (line 403)
- `packages/cli/src/agent/installation.ts:203` — `registerProtocol` and `removeProtocol` (`:227`)

## Tests

- `packages/core/test/link.test.ts` — allowlist, limits, lowercase, codes, `PLUG-` rejected; the exact 3.2.0 table, the old names read as the English ones with the same limits, `buildLink` with `legacy`, and no other source file or user doc writing an old link (R2, R20)
- `packages/cli/test/protocol.test.ts` — registration and removal per system, `osacompile` failure, `link` command with an extra argument and `--all-data`
- `packages/cli/test/flags-and-errors.test.ts` — `link <url> -v` only shows the version (R12).
- No test: spaces at the ends, empty `#`/`@`/`:`, `--help` on `link`.

## Known failures

None.
