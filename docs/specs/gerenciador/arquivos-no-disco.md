# Arquivos no disco

> Estado: pronto · Área: gerenciador

## O que faz

Mapa de tudo o que o agente lê e grava no computador. Tudo fica na pasta do usuário, sem administrador. `SA_HOME` troca a pasta do usuário no gerenciador e nos caminhos do agente (usado nos testes); `CLAUDE_CONFIG_DIR` troca a do Claude Code.

## Regras

R1. Dados do agente em `~/.specialist-agent/`:

| Caminho | O que tem | Quem grava |
| --- | --- | --- |
| `agente.json` | código secreto, geração, porta, pid, versão, início (modo 600) | `estado.ts` |
| `janelas.json` | sha256 das 20 chaves de janela (modo 600) | `servidor.ts` |
| `app-settings.json` | ajustes e `lastCheck` | `store.ts` |
| `registry.json` | o que o app instalou ou a pessoa marcou | `store.ts` |
| `status.json` | situação de cada coisa instalada | `controller.ts` |
| `usage.json` | índice de uso por arquivo e por dia | `usage.ts` |
| `versoes-anteriores.json` | versões para voltar e versões ignoradas | `versoes.ts` |
| `web.json` | skills levadas para a web | `web.ts` |
| `catalog.json` | catálogo baixado do site | `catalog.ts` e o terminal (`packages/cli/src/context.ts:67`) |
| `app-feed.json` | feed baixado do site | `catalog.ts` |
| `disabled/skills/` | pastas das skills desligadas | `claude.ts` |
| `disabled/mcp.json` | configuração dos conectores desligados | `claude.ts` |
| `lixeira/` | pastas removidas quando o sistema não tem lixeira | `sistema.ts` |
| `logs/agente.log`, `.1` | registro; passou de 1 MB, vira `.1` (`log.ts:6,25`) | `log.ts` |
| `conta/conta.json` | refresh token do Google (modo 600) | `account/cofre.ts` |
| `conta/perfil.json`, `conta/dispositivo.json` | perfil local e id do computador | `account/local.ts` |
| `agente/versoes/<v>/`, `agente/atual.json`, `agente/iniciar.mjs`, `agente/icone.*` | o agente instalado, o carregador e o ícone dos atalhos | `atualizacao.ts` e `packages/cli` |

R2. Também ficam em `~/.specialist-agent/`, gravados por outras partes: `node/` e `bin/` (instaladores). Dados do controlador de contexto aberto (`biblioteca/`, `perfis.json`, `mcp-medidas.json`) também podem estar lá; este repositório não os grava.
R3. Pasta base, `~/SpecialistAgent/` por padrão: programas e modelos instalados. `Para a web/` guarda os `.zip` das skills. O ajuste `base` troca a pasta (`inicio.ts:48`, `rpc.ts:199`).
R4. Arquivos do Claude Code que o agente lê: `~/.claude/plugins/installed_plugins.json`, `known_marketplaces.json`, os marketplaces locais, `plugin.json` e `.mcp.json` dentro da pasta de cada plugin (`claude.ts:155-156`), `~/.claude/skills/`, `~/.claude/settings.json`, `~/.claude.json` e `~/.claude/projects/` (só leitura, para o uso).
R5. Arquivos do Claude Code que o agente altera: `~/.claude/skills/` (move pastas ao ligar e desligar); `~/.claude.json` e `~/.claude/settings.json` só quando o comando `claude` não existe.
R6. JSON gravado por `writeJson` (`files.ts:14-19`) vai para `<arquivo>.<pid>.tmp` e troca de nome; o cache do catálogo do terminal faz o mesmo com `<arquivo>.tmp` (`packages/core/src/node/catalog.ts:40-45`). `agente.json`, `janelas.json`, `conta/conta.json` e `agente/atual.json` são gravados direto, sem temporário.
R7. JSON que não pode ser lido vale como vazio (o padrão de cada arquivo).
R8. `specialist-gerenciador agente remover` tira os atalhos, o início automático e os links `specialist-agent://`, e apaga `agente/`, `node/` e o comando no terminal (no Windows, `bin/` e `node/` somem uns 2 segundos depois). Com `--tudo`, apaga `~/.specialist-agent` inteira, mas só se não houver nada guardado: ele recusa, e lista o que achou, quando há item desligado em `disabled/`, conteúdo em `biblioteca/`, `lixeira/` ou `conta/`, `perfis.json` ou arquivo ilegível (`itensGuardados` e `recusaRemoverTudo`, em `packages/cli/src/agente/instalacao.ts`). A pasta base, `~/.claude/` e `~/.claude.json` ficam.
R9. Fora de `~/.specialist-agent`, o instalador do agente grava (`packages/cli/src/agente/instalacao.ts:119-124`):

- Linux: `~/.local/share/applications/specialist-agent.desktop` e `specialist-agent-link.desktop`, `~/.config/autostart/specialist-agent-agente.desktop`, `~/.local/bin/specialist-agent` e, pelo `xdg-mime`, `~/.config/mimeapps.list`;
- Mac: `~/Applications/` (o app), `~/Library/LaunchAgents/` (início automático) e `~/.local/bin/specialist-agent`;
- Windows: atalhos no menu Iniciar, na área de trabalho e na pasta Inicializar, e as chaves do HKCU `...\Uninstall\SpecialistAgent` e `Software\Classes\<protocolo>` (`packages/cli/src/agente/sistemas.ts:11,14`).
R10. `SA_HOME` vale no gerenciador (`inicio.ts:45`) e em `packages/cli/src/agente/caminhos.ts:29`. O cache do catálogo do terminal (`packages/cli/src/context.ts:16`) usa sempre a pasta real do usuário.

## Arquivos

- `apps/gerenciador/src/agente/env.ts:40` — todos os caminhos do gerenciador
- `apps/gerenciador/src/agente/files.ts:5` — leitura e gravação de JSON
- `apps/gerenciador/src/agente/versoes.ts:32` — arquivo das versões
- `apps/gerenciador/src/agente/web.ts:44` — arquivo da web
- `apps/gerenciador/src/agente/inicio.ts:146` — arquivo das chaves de janela
- `packages/cli/src/agente/caminhos.ts:29` — caminhos do agente instalado
- `packages/cli/src/agente/instalacao.ts` — `remover`, o que o `agente remover` apaga

## Testes

- Cada arquivo é exercitado nos testes da feature dona, com uma pasta de usuário falsa (`apps/gerenciador/tests/agente/*.test.ts`).
- `packages/cli/test/agente.test.ts:47` — atalhos do Linux, ícone, remover sem e com `--tudo`.
- Sem teste para R6 e R7.

## Falhas conhecidas

- Só `agente.json`, `janelas.json`, `agente.log` e `conta/conta.json` são criados com modo 600 (`estado.ts:33`, `servidor.ts:130`, `log.ts:29`, `apps/gerenciador/src/agente/account/cofre.ts:14`). Os outros herdam o padrão; `disabled/mcp.json` pode conter tokens de conectores em texto claro.
- `editMcp` lê `~/.claude.json` ilegível como `{}` e regrava o arquivo inteiro (`claude.ts:198-202`); `setPlugin` faz o mesmo com `settings.json` (`claude.ts:99,211-213`). Isso contraria `AGENTS.md:18`.
- `agente.json`, `janelas.json`, `conta/conta.json` e `agente/atual.json` são gravados sem temporário (`estado.ts:33`, `servidor.ts:130`, `apps/gerenciador/src/agente/account/cofre.ts:14`, `atualizacao.ts:133`, `packages/cli/src/agente/instalacao.ts:83`, `packages/cli/src/agente/caminhos.ts:63`) e podem ficar pela metade se o processo cair.
- `writeJson` deixa `<arquivo>.<pid>.tmp` órfão se o processo cair entre gravar e trocar de nome (`files.ts:16-18`); nada limpa esses arquivos.
- Não há versão de formato conferida na leitura (`store.ts:29`, `web.ts:45`, `versoes.ts:138`): um arquivo de versão futura é lido como se fosse da atual.
- Nada limpa a `lixeira/` própria (`sistema.ts:146-148`) nem os `.zip` órfãos de `Para a web/`; esquecer um item apaga só os `.zip` dele (`web.ts:91-105`).
