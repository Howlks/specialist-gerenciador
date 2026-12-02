# Specialist Agent plugin for Claude Code

Enables the Specialist Agent MCP connector in Claude Code through the plugin format. It is the same connector as `claude mcp add ... npx -y specialist-agent mcp`, pinned to the released CLI version, and compact (`--compacto`) from the first release that accepts the flag (after 3.2.0): Claude searches the catalog, shows the packs, checks the PC and sends the request to the manager, which shows the plan. Nothing is installed without your confirmation in the manager window.

```text
/plugin marketplace add Howlks/specialist-gerenciador
/plugin install specialist-agent@specialist-agent
```

It needs Node.js 20 or newer (`npx` downloads the `specialist-agent` package from npm).

*Em português:* liga o conector MCP do Specialist Agent no Claude Code como plugin. Nada é instalado sem a sua confirmação na janela do gerenciador.
