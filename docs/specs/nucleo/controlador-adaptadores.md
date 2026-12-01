# Controlador: adaptadores (Claude Code, Cursor, Codex)

> Estado: parcial · Área: núcleo

## O que faz

Cada adaptador lista o que uma IA carrega, diz como desligar cada item e onde mora o roteador. Hoje existem três: Claude Code, Cursor e Codex. ChatGPT, Gemini e outras IAs não têm adaptador.

## Regras

R1. Uma IA está presente quando a pasta dela existe: `~/.claude` ou `~/.claude.json`; `~/.cursor`; `~/.codex` (ou `CODEX_HOME`).
R2. Id do item: `<ia>:<tipo>:<nome>`; item de projeto: `<ia>:projeto:<tipo>:<nome>`. Id repetido no inventário ganha sufixo `#2`, `#3`.

**Claude Code** (`CLAUDE_CONFIG_DIR` troca a pasta)
R3. Lê: `skills/`, `agents/`, `commands/`, `plugins/installed_plugins.json`, `settings.json` (`enabledPlugins`, `skillOverrides`, `env`), `~/.claude.json` (`mcpServers` do usuário e por projeto, `disabledMcpServers`), `CLAUDE.md`.
R4. Lê do projeto: `.claude/skills|agents|commands`, `.claude/settings.json`, `.claude/settings.local.json`, `.mcp.json`, `CLAUDE.md`, `.claude/CLAUDE.md`, `CLAUDE.local.md`.
R5. Escreve: move skills, agentes e comandos; edita `~/.claude.json` e `settings.json`.
R6. Plugin do usuário é gerenciável pela `flag`. Plugin de projeto não é. Plugin com hooks nunca é guardado por perfil.
R7. Roteador: `~/.claude/skills/specialist-roteador/SKILL.md`. Conector: `mcpServers.specialist-agent`. No Windows (`os: 'win'`), o conector do Specialist Agent tem `command` `cmd` e `args` `["/c", "npx", ...]` nas três IAs: Claude Code, Cursor (R11) e Codex (R15). Fora do Windows, `npx` (veja `controlador-roteador-e-sugestao.md`, R3).

**Cursor**
R8. Lê: `~/.cursor/skills`, `~/.agents/skills`, `~/.claude/skills`, `~/.codex/skills`, `~/.cursor/mcp.json`. As pastas do Claude Code e do Codex são fixas: ignora `CLAUDE_CONFIG_DIR` e `CODEX_HOME`.
R9. `~/.claude/skills` e `~/.codex/skills` são só leitura. `~/.agents/skills` é só leitura quando o Codex existe.
R10. Lê do projeto: skills em `.cursor`, `.agents`, `.claude`, `.codex`; `.cursor/rules/*.mdc`; `.cursor/mcp.json`; `AGENTS.md`.
R11. Escreve: move skills de `~/.cursor/skills` e, quando o Codex não existe, de `~/.agents/skills`; edita `~/.cursor/mcp.json`. Roteador como skill em `~/.cursor/skills` ou, com `--projeto` e projeto aberto, como `.cursor/rules/specialist-roteador.mdc`. O conector vai sempre para `~/.cursor/mcp.json`.
R12. As regras do usuário do Cursor ficam fora de arquivo: não são lidas.

**Codex**
R13. Lê: `~/.agents/skills`, `~/.codex/skills`, `config.toml` (`[mcp_servers.<nome>]`, `[[skills.config]]`), `AGENTS.override.md` ou `AGENTS.md`.
R14. Lê do projeto: `.agents/skills`, `.codex/config.toml` (só os conectores), o `AGENTS.override.md` ou `AGENTS.md` da pasta aberta.
R15. Escreve: move skills, edita a linha `enabled` da tabela e acrescenta `[mcp_servers.specialist-agent]`.

**Custo e estado**
R16. Skill, agente ou comando com `disable-model-invocation: true` custa 0.
R17. O roteador `specialist-roteador` e o conector `specialist-agent` (também como plugin) nunca são gerenciáveis.
R18. Claude Code: `skillOverrides` (o do projeto vence o do usuário): `off` e `user-invocable-only` desligam a skill; `name-only` custa só o nome.
R19. Claude Code: `ENABLE_TOOL_SEARCH` (do ambiente ou do `env` do `settings.json`) ausente, vazio, `true` ou `1`: conector MCP custa só os nomes das ferramentas, salvo `alwaysLoad: true`. Outro valor: custa as ferramentas inteiras.
R20. Claude Code: `disabledMcpServers` do projeto aberto desliga o conector com aquele nome, seja do usuário ou do projeto.
R21. Claude Code: plugin do usuário fica ligado salvo `false` no `enabledPlugins` do usuário ou do projeto. Plugin de projeto só fica ligado com `true` num dos dois.
R22. Codex: `[[skills.config]]` com `enabled = false` do `config.toml` do usuário desliga a skill pelo `name` ou pelo `path`, também as do projeto.
R23. Codex: cada `AGENTS.md` conta no máximo 32 KiB.

## Arquivos

- `packages/core/src/node/controlador/adaptador.ts:57` — interface `Adaptador` e leituras comuns; `:55` — comando do conector por sistema; `:73` — `protegido`; `:205` — `itemMcp`
- `packages/core/src/controlador/descricao-mcp.ts:47` — descrição do conector, sem argumento nem endereço inteiro (`controlador-biblioteca.md`, R18)
- `packages/core/src/node/controlador/claude.ts:48` — `criarClaude`
- `packages/core/src/node/controlador/cursor.ts:30` — `criarCursor`
- `packages/core/src/node/controlador/codex.ts:33` — `criarCodex`
- `packages/core/src/node/controlador/controlador.ts:139` — `universo`, sufixo dos ids repetidos
- `packages/core/src/node/controlador/biblioteca.ts:268` — `criar`, grava roteador e conector
- `packages/core/src/controlador/toml.ts` — leitura e edição do TOML
- `packages/core/src/controlador/tipos.ts:6` — `IAS`

## Testes

- `packages/core/test/controlador-adaptadores.test.ts` — leitura dos três e roteador, sobre `packages/core/test/casa-falsa.ts`; `controlador-adaptadores.test.ts:219` — conector com `cmd /c npx` no Windows nas três IAs (R7)
- `packages/core/test/controlador-biblioteca.test.ts` — escrita: guardar e devolver por arquivo, json, flag e toml; perfis; roteador; `:525` — descrição do conector sem segredo
- `packages/core/test/controlador-puro.test.ts` — TOML do Codex, cabeçalho YAML

## Falhas conhecidas

- Suspeita: ninguém conferiu num Windows de verdade se o conector `cmd /c npx` inicia no Cursor e no Codex. Os testes só conferem o que é gravado (`cursor.ts:64`, `codex.ts:72`).
- Suspeita: o Cursor não cria roteador quando enxerga o do Claude Code; se a biblioteca do Claude esvazia, o roteador some e o Cursor fica sem (`cursor.ts:71`).
- Cursor: `--projeto` sem projeto aberto cria a skill do usuário sem avisar (`cursor.ts:67`).
- Suspeita: plugin do usuário ausente de `enabledPlugins` é tratado como ligado (`packages/core/src/node/controlador/claude.ts:96`).
- Suspeita: conectores do `.mcp.json` do projeto contam como ligados sem conferir `enabledMcpjsonServers` nem `enableAllProjectMcpServers` (`packages/core/src/node/controlador/claude.ts:159`).
- Codex com `mcp_servers` em tabela inline ou chave pontilhada: os conectores não são listados (`codex.ts:24`), o roteador não acha o `specialist-agent` (`codex.ts:71`) e a escrita acrescenta `[mcp_servers.specialist-agent]` (`packages/core/src/node/controlador/biblioteca.ts:287`, `packages/core/src/node/controlador/biblioteca.ts:289`). Isso define a mesma chave duas vezes e deixa o `config.toml` inválido.
- Suspeita: o `[[skills.config]]` do `.codex/config.toml` do projeto é ignorado (`codex.ts:38`).
- Suspeita: o Codex junta os `AGENTS.md` da raiz do repositório até a pasta aberta; o adaptador lê só o da pasta aberta (`codex.ts:57`).
- Não lidos: comandos e `.cursorrules` do Cursor, prompts do Codex.
