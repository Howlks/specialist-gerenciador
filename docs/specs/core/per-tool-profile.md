# Profile that keeps on only some of a connector's tools

> Status: ready · Area: core

## What it does

A profile used to turn on the whole MCP connector or stash the whole of it. With `tools`, it says which tools of a connector stay on (`playwright`: only `browser_navigate` and `browser_click`) and the others leave the AI's context. It works in Claude Code, Codex, Antigravity, Gemini CLI, VS Code (Copilot) and OpenCode; in Cursor and Windsurf the connector stays whole and the result says so. `context` shows what each tool weighs and what the filter saves. The savings are the real ones of each AI: with the tool search of Claude Code on (its default), each tool weighs only its name, so the gain there is small, and no text promises more. It is large in the AIs that load every description, and in Claude Code with that search off.

## What each AI does with a tool that is off

Read in the official pages on 2026-12-25.

- **Claude Code:** a deny rule with only the tool name, `mcp__<connector>__<tool>`, takes the tool out of the context, not only the call ([permissions](https://code.claude.com/docs/en/permissions.md): "removes the tool from Claude's context entirely, so Claude never sees it"). A rule with parentheses only blocks the call. Added in the middle of a session with tool search on, the definitions already sent stay until a new session ([prompt caching](https://code.claude.com/docs/en/prompt-caching.md#denying-an-entire-tool)). With [tool search](https://code.claude.com/docs/en/mcp.md#scale-with-mcp-tool-search), only the names and the server instructions load at the start.
- **Codex:** the [page](https://learn.chatgpt.com/docs/extend/mcp.md?surface=cli) calls `enabled_tools` the tool allowlist and `disabled_tools` the deny list applied after it, and does not say whether the model sees the others. The code does: `prepare_tools_for_model` passes the list through `filter_tools` before the model gets it ([connection_manager.rs](https://github.com/openai/codex/blob/main/codex-rs/codex-mcp/src/connection_manager.rs)).
- **Cursor:** no file filters tools; its documentation only turns whole servers on and off. The choice per tool is made in its window.
- **Antigravity:** `enabledTools` and `disabledTools` per server in `mcp_config.json`; the others "are hidden" from the agent, and `disabledTools` wins ([page](https://antigravity.google/docs/mcp)).
- **Gemini CLI:** `includeTools` and `excludeTools` per server in `settings.json`; an excluded tool is "not available to the model" and wins ([page](https://github.com/google-gemini/gemini-cli/blob/main/docs/tools/mcp-server.md); `isEnabled` in `packages/core/src/tools/mcp-client.ts`).
- **OpenCode:** `permission` with `<server>_<tool>`. The last entry that matches decides, and a tool that ends in `deny` does not go to the model (`resolveTools` in `packages/opencode/src/session/llm/request.ts`, read in 1.17.20, 1.18.0 and 1.19.6).
- **VS Code:** `tools` per server in Copilot's `mcp-config.json`; `*` is all of them ([page](https://code.visualstudio.com/docs/agents/reference/mcp-configuration)). The `mcp.json` of the editor's profile has no such key.
- **Windsurf:** its pages name no filter ([page](https://docs.devin.ai/desktop/cascade/mcp)).

For OpenCode and Copilot CLI, `operations/real-apps-check.md` R7 looks at what the program sends to the model.

## Rules

**Profile**
R1. `tools` in a profile of `profiles.json`: connector name to the list of tools that stay on, with the names the connector announces, without `mcp__`. The person writes it by hand, with the names `context --tools` shows (R15). A value that is not a list of texts, or an empty list, counts as missing. The library reads and keeps the key; it does not use it.
R2. A connector in `tools`, by its id or name in any case, counts as one in the profile's `include`: it stays, or comes back from the library, even when nothing else brings it. `exclude` wins, and then `tools` says nothing about it. The recommendations of `context` do not offer to stash it.

**Apply**
R3. A connector is filtered when it is manageable, on after the profile, not pinned and measured (`context --measure`). Any other stays whole and goes to `whole` with the reason: `not-manageable`, `off`, `pinned` or `not-measured`.
R4. The tools of the list that the measurement has stay on and the others go off. A name the measurement does not have goes to `unknown`. When it has none of them, nothing is filtered (`no-known-tools`).
R5. Claude Code: each tool that goes off becomes `mcp__<connector>__<tool>` at the end of `permissions.deny` in the user's `settings.json` (of `CLAUDE_CONFIG_DIR`, when set); never a project file. In a rule, any character outside `A-Za-z0-9_-` becomes `_`. A rule already there is not repeated and is not ours. A connector whose rule could reach another one (its name has `__` or ends in `_`, or two names give the same rule) stays whole (`ambiguous-name`).
R6. Codex: `enabled_tools = [...]` in `[mcp_servers.<connector>]` of `config.toml` (of `CODEX_HOME`, when set), in the order of the measurement. Only that line changes. A line of the person gives way and comes back as it was, with its comment. A value in several lines is not touched (`multiline-value`). The person's `disabled_tools` goes on.
R6a. Antigravity (`enabledTools`), Gemini CLI (`includeTools`) and VS Code (`tools`): the list of the tools that stay goes inside the connector, in `mcpServers.<connector>` of the user's file. Only that value changes; the person's comes back as written, and their `disabledTools` or `excludeTools` goes on. A connector in another file of the AI (the `mcp.json` of VS Code's profile) stays whole (`no-filter-in-file`).
R6b. OpenCode: `"<connector>_<tool>": "deny"` for each tool that goes off, at the end of `permission` in the user's `opencode.jsonc` or `opencode.json`; any character outside `A-Za-z0-9_-` becomes `_`. A text in `permission` becomes its `*` entry. A tool already denied is not repeated. When the person has an entry of another value for one of those tools, the connector stays whole (`own-permissions`); when the names of two connectors or tools may be the same, too (`ambiguous-name`).
R6c. The files of R6a and R6b may have comments and commas after the last item: they stay.
R7. An AI with no filter (`no-filter-in-ai`): the connector stays whole and the result says what it weighs. It is never stashed because of that.
R8. A connector that is in the library comes back and is filtered right after; it is still in the state from before the profiles, so going back stores it again.
R9. The way back is in `~/.specialist-agent/tool-filters.json`, one entry per AI: the file, the cut that undoes the change, the fingerprints of the file before and after, and each connector with the rules added or the line or value written and the one it replaced. Nothing else of the file goes there. The note is written before the file and leaves if the file cannot be written. A note this version cannot read stops the change.
R10. Going back undoes the filter first and then the library restores. A file no one changed after the profile comes back byte for byte. In a changed one, only what the profile added leaves: the rules that are still there, and the line or list while it is still the same. A profile over another takes the last filter out before writing its own. A file that cannot be read stops the way back with nothing changed. `library store` and `library return` do not touch the filter.
R11. `--dry-run`, `--explain`, the window's preview and `activate_profile` write nothing and give the same result as the real change.
R12. A profile never starts a connector. In Claude Code a tool the connector gains later is on until it is measured and the profile is applied again; in OpenCode too; in the others it is off, because the list says what is on.

**Cost**
R13. The inventory counts only the tools that are on, also when the person wrote the filter by hand: in Claude Code, the exact rules in `permissions.deny` of the user's `settings.json` and of the project's `.claude/settings.json` and `.claude/settings.local.json`; in the others, the keys of R6 to R6b in the user's file. `fullTokens` stays the whole connector's. A connector not measured does not change.
R14. A measured connector of the inventory has `enabledTools` (names), `costPerTool` (name to tokens) and `namesOnly`.
R15. `context --tools <connector>` takes an id or a name and shows, for each AI that has it, a line per tool with the tokens and `ligada` or `desligada`, how many are on, what they weigh and what the filter saves. Not measured: it points to `context --measure`. A name not found or ambiguous exits with 1. The general table shows `n/m` next to a filtered connector.
R16. The result of a profile has `toolFilters`: `filtered` (the tools that stay and the ones that leave, each with its tokens), `unknown`, `whole`, `released` (connectors that get their tools back) and the file. `savings` is what the inventory weighs before minus after. `profile`, `--explain`, `--restore` and the window's confirmation show it. A filter that could not be written is an error of the result (exit 1) and the rest of the profile stays applied.
R17. `activate_profile` also returns `filtered` (`connector`, `enabled`, `total`) and `unfiltered` (`connector`, `reason`, and `tokens` when measured); compact mode drops them when empty.
R18. `agent uninstall --all-data` refuses while `tool-filters.json` has a filter: it is the only way back.
R19. A connector stored by hand (`library store`, the window's switch) while the filter is on goes to the library with the tools it had before the profile, in the AIs that keep the list inside the entry that leaves the file (Antigravity, Gemini CLI and VS Code); the other connectors keep the filter. When nothing could be stored, the filter and its way back stay as they were. Codex turns the entry off in place, so its line and its way back stay.

## Files

- `packages/core/src/node/tool-filter-text.ts:1` — the cuts in each file (R5 to R6c, R10)
- `packages/core/src/node/tool-filters.ts:1` — the plan, the note, the write, the way back and the weight of what is on (R3 to R10, R13, R14)
- `packages/core/src/node/context-controller.ts:304` — the profile change over the library's, with the filter around it (R2, R8, R11, R15, R16)
- `packages/cli/src/commands/context.ts:61` — `--tools` (R15); `packages/cli/src/commands/library.ts:47` — `showChange` (R16); `packages/cli/src/mcp/context-tools.ts:97` — `activate_profile` (R17); `packages/cli/src/agent/installation.ts:464` — `storedItems` (R18)
- `apps/manager/src/agent/profiles.ts:186` — `change`; `apps/manager/src/interface/src/features/profiles/ProfileModal.tsx:1` — the confirmation (R16)

## Tests

- `packages/core/test/tool-filters.test.ts` — the text of each file in many layouts (indentation, line endings, one line, comments, a byte order mark) and back byte for byte; on a fake home, apply and restore compared byte by byte in Claude Code and Codex with the person's own rules, a file that did not exist, `CLAUDE_CONFIG_DIR` and `CODEX_HOME`, the same in the four AIs of R6a and R6b with comments in the file, every reason to stay whole, a stored connector, profile over profile, a file changed after the profile, files and notes that cannot be read, simulations; the weights and the savings against the inventory (R2 to R14, R16). A filtered connector stored by hand comes back with its own tools, and a store that fails changes nothing (R19).
- `packages/cli/test/tool-filters.test.ts` — the real terminal in both languages, `activate_profile` and the refusal of `--all-data` (R11, R15 to R18).
- `apps/manager/tests/agent/profiles.test.ts` — the window's preview and job (R11, R16).

## Known failures

- Not tried in a real session of Claude Code, Codex, Antigravity or Gemini CLI: what is said above comes from their pages and code.
- OpenCode: an agent with its own `permission` may allow a tool again, and a project's `opencode.json` is not read for the weight.
- The filter lives in the manager because `specialist-context` 3.0.0 does not have it. The library's own terminal and its automatic mode do not apply it, and its `profile --restore` leaves it in place; `specialist-agent profile --restore` still takes it out. When the library gets it, it takes over the note.
- Three layouts do not come back byte for byte after any profile, with or without `tools`, because of the library: a `config.toml` that does not end in exactly one line break comes back with one; stashing a plugin leaves an empty `enabledPlugins` in a `settings.json` that had none; and up to 3.0.0 it writes that file again with its own layout (3.1.0 does not). No value of the person changes.
- The window's job checks again the items that turn on and leave (`manager/profiles-screen.md` R16), not the tools: a list edited between the confirmation and the job applies as it is then.
- A rule in the user's `settings.json` also reaches a project connector with the same name.
- Codex may load less than what is counted if it starts to defer tools; the count is the full one.
- Outside this spec: plugin and project connectors, which profiles do not change. Editing the list in the window: `manager/profiles-screen.md`. Suggesting it from the task: `advisor.md`. Carrying `tools` in a `SAP-` code: `core/shared-profiles.md`.
