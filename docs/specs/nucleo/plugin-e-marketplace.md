# Plugin e marketplace do Claude Code

> Estado: parcial · Área: núcleo

## O que faz

O repositório é um marketplace de plugins do Claude Code com um plugin só. O plugin registra o conector MCP do Specialist Agent. É o caminho para ter o conector sem instalar o gerenciador.

## Regras

**Marketplace e plugin**

R1. `.claude-plugin/marketplace.json` declara o marketplace `specialist-agent`, dono `Howlks`, com um plugin de `source` `./plugins/specialist-agent`.
R2. O plugin tem `plugin.json` (nome, descrição, autor, licença MIT), `.mcp.json` e o lançador `bin/conector.mjs`.
R3. `.mcp.json` registra `specialist-agent` com `command` `node` e `args` `["${CLAUDE_PLUGIN_ROOT}/bin/conector.mjs"]`. O lançador abre `npx -y specialist-agent mcp`, sem `--compacto`, com a entrada e a saída ligadas ao processo: por `cmd /c npx` no Windows e por `npx` nos outros sistemas. Ele sai com o código do filho. É o mesmo comando do caminho manual da ajuda do terminal (`claude mcp add --scope user specialist-agent -- npx -y specialist-agent mcp`, `packages/cli/src/help.ts:162`), e o pacote do npm se chama `specialist-agent`.
R4. O plugin não traz skills, hooks, comandos nem agentes.
R5. A instalação é `/plugin marketplace add Howlks/specialist-agent` e depois instalar o plugin `specialist-agent`.

**No controlador**

R6. O controlador trata como protegido todo plugin cujo id, antes do `@`, é `specialist-agent`, de qualquer marketplace. Protegido nunca vai para a biblioteca (`gerenciavel` falso).
R7. O roteador não registra o conector no `~/.claude.json` quando já existe `mcpServers.specialist-agent` lá, ou quando `installed_plugins.json` tem um plugin `specialist-agent@<qualquer marketplace>`, em qualquer escopo, que o `enabledPlugins` do usuário não marca como `false`.
R8. No inventário, o plugin protegido aparece com o motivo `conector do Specialist Agent`.
R9. A busca `achar_skills` pula o plugin protegido e as partes dele.
R10. O custo em tokens do plugin soma a listagem das partes e os conectores MCP do `.mcp.json` dele (ou de `mcpServers` do `plugin.json`, se o `.mcp.json` não existir).

**Manifesto e requisitos**

R11. O `marketplace.json` traz ainda `owner.email` e `metadata.description`. A entrada do plugin traz `description`, `license` `MIT`, `homepage`, `repository`, `keywords` e `category` `productivity`.
R12. O README do plugin pede Node.js 20 ou mais novo, o mesmo `engines` `>=20` de `packages/cli/package.json`.

## Arquivos

- `.claude-plugin/marketplace.json` — marketplace
- `plugins/specialist-agent/.claude-plugin/plugin.json` — manifesto do plugin
- `plugins/specialist-agent/.mcp.json` — registro do conector
- `plugins/specialist-agent/bin/conector.mjs` — lançador: escolhe `cmd /c npx` ou `npx` e repassa o código de saída
- `plugins/specialist-agent/README.md` — instalação e requisito de Node
- `packages/core/src/node/controlador/adaptador.ts:67` — `protegido`
- `packages/core/src/node/controlador/claude.ts:85` — plugins no inventário, custo e motivo
- `packages/core/src/node/controlador/claude.ts:178` — `temConector`
- `packages/core/src/node/controlador/controlador.ts:353` — `achar` pula protegidos

## Testes

- `packages/cli/test/marketplace.test.ts` — nome e dono do marketplace, `source` em `./plugins/`, nome e licença MIT do `plugin.json`, conteúdo exato do `.mcp.json`, o comando do lançador por sistema e o vínculo com a ajuda do terminal e o nome do pacote. Roda o lançador com um `npx` falso no PATH e confere os argumentos e o código de saída.
- `packages/core/test/controlador-adaptadores.test.ts:106` — plugin instalado no escopo do usuário, sem entrada em `enabledPlugins`: o roteador não registra o conector. Não cobre plugin desligado nem escopo de projeto.

## Falhas conhecidas

- O `.mcp.json` do plugin não usa `--compacto`; o roteador registra com `--compacto` (`packages/core/src/controlador/roteador.ts:27`). Quem instala pelo plugin recebe as descrições longas.
- Não conferido: o plugin instalado de verdade no Claude Code, no Windows. O teste roda o lançador com um `npx` falso.
- O `npx -y specialist-agent` sem versão pega sempre a última publicada.
- `/plugin marketplace add Howlks/specialist-agent` só funciona com o repositório público.
- O marketplace só lista o próprio conector. Os plugins do catálogo não são oferecidos por ele.
- `temConector` (`packages/core/src/node/controlador/claude.ts:176-178`) não lê `scope` nem `projectPath` do `installed_plugins.json`, nem o `enabledPlugins` do projeto. Um plugin instalado só no escopo de outro projeto, ou desligado só neste projeto, conta como ligado, e o roteador não registra conector nenhum. O inventário (`claude.ts:93-95`) faz essa conta certa.
