# Plugin do Specialist Agent para o Claude Code

Liga o conector MCP do Specialist Agent no Claude Code pelo formato de plugin. É o mesmo conector de `claude mcp add ... npx -y specialist-agent mcp`, fixado na versão lançada do CLI, e compacto (`--compact`) a partir da primeira versão que aceita essa opção (depois da 3.2.0): o Claude busca no catálogo, mostra os packs, confere o PC e manda o pedido para o gerenciador, que mostra o plano. Nada é instalado sem a sua confirmação na janela do gerenciador.

```text
/plugin marketplace add Howlks/specialist-gerenciador
/plugin install specialist-agent@specialist-agent
```

Precisa do Node.js 20 ou mais novo (o `npx` baixa o pacote `specialist-agent` do npm).

*In English: [README.md](README.md) (a versão de referência).*
