# Arquivos no disco

> Estado: pronto · Área: gerenciador

## O que faz

Mapa de tudo o que o agente lê e grava no computador. Tudo fica na pasta do usuário, sem administrador. `SA_HOME` troca a pasta do usuário (usado nos testes) e `CLAUDE_CONFIG_DIR` troca a do Claude Code.

## Regras

R1. Dados do agente em `~/.specialist-agent/`:

| Caminho | O que tem | Quem grava |
|---|---|---|
| `agente.json` | código secreto, geração, porta, pid, versão, início (modo 600) | `estado.ts` |
| `janelas.json` | sha256 das 20 chaves de janela (modo 600) | `servidor.ts` |
| `app-settings.json` | ajustes e `lastCheck` | `store.ts` |
| `registry.json` | o que o app instalou ou a pessoa marcou | `store.ts` |
| `status.json` | situação de cada coisa instalada | `controller.ts` |
| `usage.json` | índice de uso por arquivo e por dia | `usage.ts` |
| `versoes-anteriores.json` | versões para voltar e versões ignoradas | `versoes.ts` |
| `web.json` | skills levadas para a web | `web.ts` |
| `catalog.json` | catálogo baixado do site | `catalog.ts` |
| `app-feed.json` | feed baixado do site | `catalog.ts` |
| `disabled/skills/` | pastas das skills desligadas | `claude.ts` |
| `disabled/mcp.json` | configuração dos conectores desligados | `claude.ts` |
| `lixeira/` | pastas removidas quando o sistema não tem lixeira | `sistema.ts` |
| `logs/agente.log`, `.1` | registro | `log.ts` |
| `conta/conta.json` | refresh token do Google (modo 600) | `account/cofre.ts` |
| `conta/perfil.json`, `conta/dispositivo.json` | perfil local e id do computador | `account/local.ts` |
| `agente/versoes/<v>/`, `agente/atual.json`, `agente/iniciar.mjs` | o agente instalado e o carregador | `atualizacao.ts` e `packages/cli` |

R2. Também ficam em `~/.specialist-agent/`, gravados por outras partes: `node/` e `bin/` (instaladores), `biblioteca/`, `perfis.json` e `mcp-medidas.json` (controlador de contexto, no núcleo) e `pro/` (comando `pro`).
R3. Pasta base, `~/SpecialistAgent/` por padrão: programas e modelos instalados. `Para a web/` guarda os `.zip` das skills.
R4. Arquivos do Claude Code que o agente lê: `~/.claude/plugins/installed_plugins.json`, `known_marketplaces.json`, os marketplaces locais, `~/.claude/skills/`, `~/.claude/settings.json`, `~/.claude.json` e `~/.claude/projects/` (só leitura, para o uso).
R5. Arquivos do Claude Code que o agente altera: `~/.claude/skills/` (move pastas ao ligar e desligar); `~/.claude.json` e `~/.claude/settings.json` só quando o comando `claude` não existe.
R6. Todo JSON é gravado em arquivo temporário e trocado de nome, para nunca ficar pela metade.
R7. JSON que não pode ser lido vale como vazio (o padrão de cada arquivo).
R8. `specialist-agent agente remover` tira o agente e os atalhos; com `--tudo`, também os ajustes e o registro. O que foi instalado continua onde está.

## Arquivos

- `apps/gerenciador/src/agente/env.ts:40` — todos os caminhos
- `apps/gerenciador/src/agente/files.ts:5` — leitura e gravação de JSON
- `apps/gerenciador/src/agente/versoes.ts:32` — arquivo das versões
- `apps/gerenciador/src/agente/web.ts:44` — arquivo da web
- `apps/gerenciador/src/agente/inicio.ts:146` — arquivo das chaves de janela

## Testes

- Cada arquivo é exercitado nos testes da feature dona, com uma pasta de usuário falsa (`apps/gerenciador/tests/agente/*.test.ts`).

## Falhas conhecidas

- Só `agente.json`, `janelas.json`, `agente.log` e `conta/conta.json` são criados com modo 600. Os outros herdam o padrão; `disabled/mcp.json` pode conter tokens de conectores em texto claro.
- "JSON ilegível vale como vazio" somado a "grava o arquivo inteiro" pode apagar dados: veja `instalar-atualizar-ligar-remover.md`.
- Não há versão de formato conferida na leitura: um arquivo de versão futura é lido como se fosse da atual.
- Não há limpeza da `lixeira/` própria nem de `Para a web/`.
