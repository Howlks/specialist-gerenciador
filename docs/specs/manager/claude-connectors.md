# Turn off, turn on and remove a Claude Code connector

> Status: ready · Area: manager

## What it does

Takes one connector of the user out of Claude Code and puts it back, or removes it, without ever losing the configuration of another one with the same name. The steps and the queue are in `install-update-toggle-remove.md`; the keys and marks of the rows are in `scan-installed.md` R8.

## Rules

R1. Disable connector: keeps the whole configuration in `~/.specialist-agent/disabled/mcp.json` (mode 600 on Mac and Linux) and takes the connector out of `~/.claude.json`. Enable: puts the same configuration back, field by field. Both edit the file, with the check of `files-on-disk.md`, and do not call `claude mcp`: `remove` takes out whatever has the name at that moment, and `add-json` drops the fields it does not know and refuses names a file can have. The store is written before the connector leaves, the stored one leaves only after the file, read again, has the connector, and no configuration is ever replaced: when the name is taken by a different one, the next goes to the same file as `<name>-same-name-<8 hex>`, a name an older version shows and turns on as any other; an equal one is not repeated (`stashed-mcp.ts`). If the change of `~/.claude.json` fails and it still has that same configuration, only the copy made now is undone; in any other case it stays.
R2. Enable is refused while another connector with the name is on, and a stored configuration that is not an object is never put back.
R3. Changes of connectors run one at a time, and one that changed after the list was read is left as it is, with a line in the log.
R4. Remove: only the one that was clicked, and the others with the same name stay. The enabled one leaves with `claude mcp remove`, which also forgets its login (without `claude`, edits `~/.claude.json`); a stored one leaves the store. Its configuration is kept first in `~/.specialist-agent/removed/claude/mcp` (mode 600), for `remove --undo` (`../core/cli-update-and-list.md` R10, R12), and the log says where it is and that `~/.claude.json.sa-bak` may have it too. A command that ends well with the connector still on is a failure. A configuration another program writes under the same name while the command runs leaves with it.
R5. Before a connector moves, the policy judges the configuration of the one that was clicked, as it is on the disk at that moment (`../core/team-policy.md` R21).

## Files

- `apps/manager/src/agent/claude.ts:486` — `setMcp`; `:533` — `removeMcp`; `:332` — `editMcp`, the change of `~/.claude.json` (R1 to R4)
- `apps/manager/src/agent/stashed-mcp.ts` — the connectors that are off (R1, R2)
- `apps/manager/src/agent/removed.ts` — `removedEntry`, the place each one goes back to (R4)
- `apps/manager/src/agent/ops.ts` — `toggleSteps`, `removeSteps` (R5)

## Tests

- `apps/manager/tests/agent/same-name-claude.test.ts` — connectors with the same name, with and without the `claude` command: nothing replaced, the refusal in both languages, each row on its own, a failure between the store and the file, two changes at once, the store of an older version, and the record of each removal (R1 to R4).
- `apps/manager/tests/agent/core.test.ts` — a connector whose `claude mcp remove` fails stays, and so does the stored one (R4); `disabled/mcp.json` with mode 600 (R1).
- `apps/manager/tests/agent/terminal-beside.test.ts` — the copy of a removed one, on or off, and none when it did not leave (R4).
