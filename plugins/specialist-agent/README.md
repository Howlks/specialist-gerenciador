# Plugin do Specialist Agent para o Claude Code

Liga o conector MCP do Specialist Agent no Claude Code pelo formato de plugins. É o mesmo conector do `claude mcp add ... npx -y specialist-agent mcp`: o Claude busca no catálogo, mostra os packs, confere o PC e manda o pedido para o gerenciador, que mostra o plano. Nada é instalado sem a sua confirmação na janela do gerenciador.

```text
/plugin marketplace add Howlks/specialist-gerenciador
/plugin install specialist-agent@specialist-agent
```

Precisa do Node.js 20 ou mais novo (o `npx` baixa o pacote `specialist-agent` do npm).

*English:* adds the Specialist Agent MCP connector to Claude Code as a plugin. Nothing is installed until you confirm it in the manager window.
