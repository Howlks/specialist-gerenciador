# Instalar, atualizar, ligar, desligar e remover

> Estado: pronto · Área: gerenciador

## O que faz

Monta os passos de cada ação e põe na fila. O plano de instalar vem do núcleo (`packages/core/src/plan.ts`). As outras ações dependem do tipo da coisa instalada.

## Regras

R1. Instalar: o primeiro passo cria a pasta base. Depois vêm os pré-requisitos que faltam e, por item, um cabeçalho e os passos dele. Item sem versão para o sistema (`skip`) fica fora.
R2. Passo com `sudo` ou com o instalador do Homebrew não roda na janela: vira "copie e rode no terminal".
R3. `plan` devolve o plano sem as funções, para a janela mostrar antes de confirmar.
R4. Atualizar plugin: `claude plugin marketplace update <mkt>` (3 min) e `claude plugin update <id> --json` (5 min).
R5. Se o marketplace pedir para rodar um comando, a tarefa para e mostra o comando e o sha256. Com o aceite, roda de novo com `--accept-command <sha256>`. Sem o aceite, o passo falha.
R6. Atualizar skill: `git -C <pasta real> pull --ff-only`. Pasta: o mesmo, se tem remoto; depois `uv pip install --upgrade --torch-backend=auto <pkgs>` (item `pip`) ou os passos de dependências do item (`repo`).
R7. Atualizar programa: `npm install -g <pacote>@latest` (npm) ou os passos de instalar do item.
R8. Antes de atualizar, o agente guarda a versão em uso (veja `voltar-ignorar-novidades.md`).
R9. Ligar e desligar plugin: `claude plugin enable|disable <id> --json`. Sem o `claude`, grava `enabledPlugins[id]` em `~/.claude/settings.json`.
R10. Desligar skill: move a pasta para `~/.specialist-agent/disabled/skills`. Ligar: move de volta.
R11. Desligar conector: guarda a configuração em `~/.specialist-agent/disabled/mcp.json` e roda `claude mcp remove <nome> -s user`. Se o comando falhar, a cópia guardada é desfeita. Ligar: `claude mcp add-json -s user <nome> <json>` e tira a cópia.
R12. Sem o `claude`, ligar e desligar conector editam `mcpServers` em `~/.claude.json`.
R13. Remover plugin: `claude plugin uninstall <id> --json`. Conector: `claude mcp remove`, e tira a cópia guardada. Skill e pasta: lixeira. npm: `npm uninstall -g`.
R14. Remover programa do sistema: no Windows abre `ms-settings:appsfeatures`; nos outros, só a nota de como desinstalar. "Já tenho": só tira a marca.
R15. Toda remoção termina tirando o item do `registry.json`.
R16. Lixeira: Windows pela Lixeira do sistema (PowerShell); Linux por `gio trash`; Mac por `~/.Trash`. Se falhar, a pasta vai para `~/.specialist-agent/lixeira/<data>-<nome>`.
R17. Coisa sem a permissão da ação (`can`) devolve `null` e nada entra na fila.

## Arquivos

- `apps/gerenciador/src/agente/ops.ts:54` — plano de instalar
- `apps/gerenciador/src/agente/ops.ts:89` — passos de atualizar, ligar, desligar e remover
- `apps/gerenciador/src/agente/claude.ts:208` — plugin, skill e conector no Claude Code
- `apps/gerenciador/src/agente/sistema.ts:155` — lixeira
- `apps/gerenciador/src/agente/rpc.ts:121` — chamadas `plan`, `install`, `update`, `toggle`, `remove`

## Testes

- `apps/gerenciador/tests/agente/core.test.ts` — desligar skill e conector e devolver igual; passo com senha vira "copie e rode"; plano em inglês.
- `apps/gerenciador/tests/interface/app.test.tsx` — instalar pelo Descobrir até a Fila; ligar e desligar com o item ocupado.

## Falhas conhecidas

- Nada é fixado por commit ou hash: instalar e atualizar pegam o HEAD do repositório de terceiros. O selo de segurança não bloqueia nada aqui.
- Sem o comando `claude`, `editMcp` e `setPlugin` regravam `~/.claude.json` e `settings.json` inteiros. `readJson` devolve `{}` quando o JSON não pode ser lido, então um arquivo quebrado ou em escrita é substituído só pela chave nova. `apps/gerenciador/src/agente/claude.ts:199`, `apps/gerenciador/src/agente/claude.ts:211`, `apps/gerenciador/src/agente/files.ts:5`
- A lixeira do Windows roda com `spawnSync` e trava o servidor enquanto dura. `apps/gerenciador/src/agente/sistema.ts:164`
- No Mac, mover para `~/.Trash` falha entre volumes e cai na lixeira própria sem avisar. `apps/gerenciador/src/agente/sistema.ts:170` (suspeita)
