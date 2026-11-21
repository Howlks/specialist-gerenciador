# Controlador: adaptadores (Claude Code, Cursor, Codex)

> Estado: parcial · Área: núcleo

## O que faz

Cada adaptador lista o que uma IA carrega, diz como desligar cada item e onde mora o roteador. Hoje existem três: Claude Code, Cursor e Codex. ChatGPT, Gemini e outras IAs não têm adaptador.

## Regras

R1. Uma IA está presente quando a pasta dela existe: `~/.claude` ou `~/.claude.json`; `~/.cursor`; `~/.codex` (ou `CODEX_HOME`).
R2. Id do item: `<ia>:<tipo>:<nome>`; item de projeto: `<ia>:projeto:<tipo>:<nome>`.

**Claude Code** (`CLAUDE_CONFIG_DIR` troca a pasta)
R3. Lê: `skills/`, `agents/`, `commands/`, `plugins/installed_plugins.json`, `settings.json` (`enabledPlugins`, `skillOverrides`, `env`), `~/.claude.json` (`mcpServers` do usuário e por projeto, `disabledMcpServers`), `CLAUDE.md`.
R4. Lê do projeto: `.claude/skills|agents|commands`, `.claude/settings.json`, `.claude/settings.local.json`, `.mcp.json`, `CLAUDE.md`, `.claude/CLAUDE.md`, `CLAUDE.local.md`.
R5. Escreve: move skills, agentes e comandos; edita `~/.claude.json` e `settings.json`.
R6. Plugin do usuário é gerenciável pela `flag`. Plugin de projeto não é. Plugin com hooks nunca é guardado por perfil.
R7. Roteador: `~/.claude/skills/specialist-roteador/SKILL.md`. Conector: `mcpServers.specialist-agent`, com `cmd /c npx` no Windows.

**Cursor**
R8. Lê: `~/.cursor/skills`, `~/.agents/skills`, `~/.claude/skills`, `~/.codex/skills`, `~/.cursor/mcp.json`.
R9. `~/.claude/skills` e `~/.codex/skills` são só leitura. `~/.agents/skills` é só leitura quando o Codex existe.
R10. Lê do projeto: skills em `.cursor`, `.agents`, `.claude`, `.codex`; `.cursor/rules/*.mdc`; `.cursor/mcp.json`; `AGENTS.md`.
R11. Escreve: `~/.cursor/skills` e `~/.cursor/mcp.json`. Roteador como skill ou, com `--projeto`, como `.cursor/rules/specialist-roteador.mdc`.
R12. As regras do usuário do Cursor ficam fora de arquivo: não são lidas.

**Codex**
R13. Lê: `~/.agents/skills`, `~/.codex/skills`, `config.toml` (`[mcp_servers.<nome>]`, `[[skills.config]]`), `AGENTS.override.md` ou `AGENTS.md`.
R14. Lê do projeto: `.agents/skills`, `.codex/config.toml`, `AGENTS.md`.
R15. Escreve: move skills, edita a linha `enabled` da tabela e acrescenta `[mcp_servers.specialist-agent]`.

## Arquivos

- `packages/core/src/node/controlador/adaptador.ts:51` — interface `Adaptador`
- `packages/core/src/node/controlador/claude.ts:47` — `criarClaude`
- `packages/core/src/node/controlador/cursor.ts:30` — `criarCursor`
- `packages/core/src/node/controlador/codex.ts:33` — `criarCodex`
- `packages/core/src/controlador/toml.ts` — leitura e edição do TOML
- `packages/core/src/controlador/tipos.ts:6` — `IAS`

## Testes

- `packages/core/test/controlador-adaptadores.test.ts` — os três, sobre `packages/core/test/casa-falsa.ts`
- `packages/core/test/controlador-puro.test.ts` — TOML do Codex, cabeçalho YAML

## Falhas conhecidas

- No Cursor e no Codex o conector é registrado como `npx` puro também no Windows; só o Claude Code recebe `cmd /c` (`cursor.ts:64`, `codex.ts:76`). Suspeita: não inicia no Windows.
- Suspeita: o Cursor não cria roteador quando enxerga o do Claude Code; se a biblioteca do Claude esvazia, o roteador some e o Cursor fica sem (`cursor.ts:70`).
- Suspeita: plugin do usuário ausente de `enabledPlugins` é tratado como ligado (`claude.ts:95`).
- Suspeita: o Codex só reconhece `[mcp_servers.x]`; tabela inline ou chave pontilhada passa despercebida (`codex.ts:24`).
- Não lidos: comandos e `.cursorrules` do Cursor, prompts do Codex.
