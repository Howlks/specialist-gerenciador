# Plugin e marketplace do Claude Code

> Estado: parcial · Área: núcleo

## O que faz

O repositório é um marketplace de plugins do Claude Code com um plugin só. O plugin registra o conector MCP do Specialist Agent. É o caminho para ter o conector sem instalar o gerenciador.

## Regras

R1. `.claude-plugin/marketplace.json` declara o marketplace `specialist-agent`, dono `Howlks`, com um plugin de `source` `./plugins/specialist-agent`.
R2. O plugin tem `plugin.json` (nome, descrição, autor, licença MIT) e `.mcp.json`.
R3. `.mcp.json` registra `specialist-agent` com `npx -y specialist-agent mcp`.
R4. O plugin não traz skills, hooks, comandos nem agentes.
R5. A instalação é `/plugin marketplace add Howlks/specialist-agent` e depois instalar o plugin `specialist-agent`.
R6. O controlador trata o plugin `specialist-agent@...` como protegido: nunca vai para a biblioteca.
R7. Com o plugin ligado, o roteador não registra um segundo conector no Claude Code.

## Arquivos

- `.claude-plugin/marketplace.json` — marketplace
- `plugins/specialist-agent/.claude-plugin/plugin.json` — manifesto do plugin
- `plugins/specialist-agent/.mcp.json` — registro do conector
- `packages/core/src/node/controlador/adaptador.ts:67` — `protegido`
- `packages/core/src/node/controlador/claude.ts:178` — `temConector`

## Testes

- `packages/cli/test/marketplace.test.ts` — "marketplace do Claude Code"

## Falhas conhecidas

- O `.mcp.json` do plugin não usa `--compacto`; o roteador registra com `--compacto`. Quem instala pelo plugin recebe as descrições longas.
- O `.mcp.json` usa `npx` puro. No Windows, o Claude Code pede `cmd /c npx` (o roteador faz isso em `claude.ts:180`). Suspeita: o conector do plugin não inicia no Windows.
- O `npx -y specialist-agent` sem versão pega sempre a última publicada.
- `/plugin marketplace add Howlks/specialist-agent` só funciona com o repositório público.
- O marketplace só lista o próprio conector. Os plugins do catálogo não são oferecidos por ele.
