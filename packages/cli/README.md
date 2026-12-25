# specialist-agent

Package manager for AI agents (Claude Code, Cursor, Codex, Antigravity, VS Code, Gemini CLI, Windsurf and OpenCode) and for AI on your computer: mods, skills, plugins, MCP connectors and programs such as Ollama and ComfyUI, with the ready-made packs from [Specialist Agent](https://specialistagent.com.br).

Plugins, mods and agents install only in Claude Code. In Antigravity, skills go to the folder its documentation names, but the program itself has not confirmed yet that it reads them.

## Open the manager

```bash
npx specialist-agent open
```

The first time, it installs the local agent in your home folder (no administrator), creates the shortcut and the autostart and opens the manager in the browser, in its own window. After that, open it from the **Specialist Agent** shortcut or with `specialist-agent open`.

Without Node.js, use the command from the site, which brings the official Node.js along:

```bash
irm https://specialistagent.com.br/install.ps1 | iex          # Windows (PowerShell)
curl -fsSL https://specialistagent.com.br/install.sh | sh     # Mac and Linux
```

The agent only listens on `127.0.0.1`, requires a secret code created at install time, refuses requests from other sites and only installs what is in the catalog, after your confirmation in the window. It updates itself through the GitHub Releases, checking the sha256 published on the site.

```bash
specialist-agent agent status            # is it running? which version?
specialist-agent agent stop             # stops it
specialist-agent agent uninstall           # uninstalls (--all-data also deletes the settings)
```

## Use from the terminal

```bash
npx specialist-agent catalog voice            # searches the catalog
npx specialist-agent catalog ollama           # everything about a project
npx specialist-agent combos canal              # a ready-made pack
npx specialist-agent install combo:canal --dry-run   # shows the plan, without installing
npx specialist-agent install SA-b2xsYW1h      # installs a setup built on the site
npx specialist-agent pc                        # what runs well on your PC
npx specialist-agent report --file security-report.md   # security report of what the AIs have installed
```

### What is installed

```bash
npx specialist-agent list                      # what each AI has, the version and what has an update (--json for scripts)
npx specialist-agent update                    # what has a newer version
npx specialist-agent update superpowers        # shows what changes and the security, asks and updates
npx specialist-agent rollback superpowers      # goes back to the version before the update
npx specialist-agent remove figma --ai cursor  # takes it out of the AI and keeps a copy
npx specialist-agent remove --undo             # brings the last removal back
```

`update`, `rollback` and `remove` do what the manager window does. Each one shows the plan and asks first; `--dry-run` only shows it. A removal touches only the items you name.

Before installing, the terminal shows the plan with all the commands and asks. Nothing opens by itself in the browser: download pages show as links.

The terminal speaks the computer's language, English or Portuguese. Use `--lang en` or `--lang pt` on any command to change it, or set the `SA_LANG` variable.

### Connectors with limits (Linux only)

```bash
npx specialist-agent install godot-mcp --sandbox --folder ~/games/my-game   # registers the connector with limits
```

With `--sandbox`, an MCP connector gets only the internet addresses (`--network`), the folders (`--folder`) and the environment variables (`--env`) you list. The plan shows these limits before you confirm.

**This works on Linux only**, in Claude Code, with [bubblewrap](https://github.com/containers/bubblewrap) installed. On Windows and on Mac, `--sandbox` does not install the connector, and the terminal says why. If a limit cannot be applied, the connector does not start. See `specialist-agent help sandbox`.

### Your rules in every AI

```bash
npx specialist-agent rules                                  # shows the instruction files each AI reads
npx specialist-agent rules install my-rule.md --dry-run     # shows where the rule goes, without writing
npx specialist-agent rules remove my-rule                   # takes out only that rule
```

## MCP connector

```bash
claude mcp add --scope user specialist-agent -- npx -y specialist-agent mcp
```

On Windows, without WSL, Claude Code starts `npx` through `cmd /c`:

```bash
claude mcp add --scope user specialist-agent -- cmd /c npx -y specialist-agent mcp
```

Add `--compact` at the end for short tool descriptions and responses (fewer tokens).

Claude can then search the catalog, see the packs, check your PC and build the plan. Actually installing only happens with your confirmation in the manager.

## Requirements

Node.js 20 or newer (the site command installs one, if missing). Programs go in the `SpecialistAgent` folder, inside your home folder; skills go to `~/.claude/skills`.

---

*Em português: [README.pt-BR.md](https://github.com/Howlks/specialist-gerenciador/blob/v3/packages/cli/README.pt-BR.md).*

Code under the MIT license. The bundled catalog (`dist/catalog.json`) uses CC BY 4.0, and the window's fonts use the SIL Open Font License 1.1: the texts are in `dist/licencas/`. The Specialist Agent name and logos are not licensed. Each catalog project has its own license; check it in the original repository.
