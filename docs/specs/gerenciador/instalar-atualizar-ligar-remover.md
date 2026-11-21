# Instalar, atualizar, ligar, desligar e remover

> Estado: pronto · Área: gerenciador

## O que faz

Monta os passos de cada ação e põe na fila. O plano de instalar vem do núcleo (`packages/core/src/plan.ts`). As outras ações dependem do tipo da coisa instalada.

## Regras

R1. Instalar: o primeiro passo cria a pasta base. Depois vêm os pré-requisitos que faltam e, por item, um cabeçalho e os passos dele. Item sem versão para o sistema (`skip`) fica fora.
R2. Passo com `sudo` ou com o instalador do Homebrew não roda na janela: vira "copie e rode no terminal".
R3. `plan` devolve o plano sem as funções, para a janela mostrar antes de confirmar. Leva itens, pré-requisitos, `torch` e pasta base.
R4. Atualizar plugin: `claude plugin marketplace update <mkt>` (3 min) e `claude plugin update <id> --json` (5 min). Marketplace `builtin` e `skills-dir` pulam o primeiro.
R5. Se o marketplace pedir para rodar um comando, a tarefa para e mostra o comando e o sha256. Com o aceite, roda de novo com `--accept-command <valor>`. Sem o aceite, o passo falha.
R6. Atualizar skill: `git -C <pasta real> pull --ff-only`. Pasta com remoto: `git -C <pasta> pull --ff-only`, sem resolver o link. Depois, item `pip`: `uv pip install --upgrade --torch-backend=auto <pkgs>`; item `repo`: os passos `shell` e `exec` que não são `git` do item, com o `torch` do PC.
R7. Atualizar programa: `npm install -g <pacote>@latest` (npm) ou os passos de instalar do item, com `torch` `cpu`.
R8. Antes de atualizar, o agente guarda a versão em uso (veja `voltar-ignorar-novidades.md`).
R9. Ligar e desligar plugin: `claude plugin enable|disable <id> --json`. Sem o `claude`, grava `enabledPlugins[id]` em `~/.claude/settings.json`.
R10. Desligar skill: move a pasta para `~/.specialist-agent/disabled/skills`. Ligar: move de volta. Se o destino já existe, o passo falha.
R11. Desligar conector: guarda a configuração em `~/.specialist-agent/disabled/mcp.json` e roda `claude mcp remove <nome> -s user`. Se o comando falhar, a cópia guardada é desfeita. Ligar: `claude mcp add-json -s user <nome> <json>` e tira a cópia.
R12. Sem o `claude`, ligar e desligar conector editam `mcpServers` em `~/.claude.json`.
R13. Remover plugin: `claude plugin uninstall <id> --json`. Conector: tira a cópia guardada e roda `claude mcp remove`. Skill e pasta: lixeira. npm: `npm uninstall -g`.
R14. Programa sem npm tem `can.remove` falso e não pode ser removido. "Já tenho": só tira a marca.
R15. O último passo de toda remoção tira o item do `registry.json`. Ele só roda se os passos antes dele, no mesmo item, deram certo. Coisa sem item do catálogo não muda o `registry.json`.
R16. Lixeira: Windows pela Lixeira do sistema (PowerShell); Linux por `gio trash`; Mac por `~/.Trash`. Se falhar, a pasta vai para `~/.specialist-agent/lixeira/<data>-<nome>`.
R17. `toggle` e `remove` de coisa sem a permissão da ação (`can`) devolvem `null` e nada entra na fila. `update` não confere `can.update`: só a janela esconde o botão.

## Arquivos

- `apps/gerenciador/src/agente/ops.ts:54` — plano de instalar
- `apps/gerenciador/src/agente/ops.ts:89` — passos de atualizar, ligar, desligar e remover
- `apps/gerenciador/src/agente/claude.ts:208` — plugin, skill e conector no Claude Code
- `apps/gerenciador/src/agente/sistema.ts:155` — lixeira
- `apps/gerenciador/src/agente/rpc.ts:121` — chamadas `plan`, `install`, `update`, `toggle`, `remove`
- `apps/gerenciador/src/agente/scanner.ts:70` — permissões (`can`) de cada tipo
- `apps/gerenciador/src/agente/jobs.ts:128` — fila: passo que falha pula o resto do item

## Testes

- `apps/gerenciador/tests/agente/core.test.ts` — desligar skill e conector e devolver igual; passo com senha vira "copie e rode"; plano em inglês.
- `apps/gerenciador/tests/interface/app.test.tsx` — instalar pelo Descobrir até a Fila; ligar e desligar com o item ocupado.
- Sem teste para `can` falso nem para remoção que falha antes de tirar do `registry.json`.

## Falhas conhecidas

- Nada é fixado por commit ou hash: instalar e atualizar pegam o HEAD do repositório de terceiros. O selo de segurança não bloqueia nada aqui.
- Sem o comando `claude`, `editMcp` e `setPlugin` regravam `~/.claude.json` e `settings.json` inteiros. `readJson` devolve `{}` quando o JSON não pode ser lido, então um arquivo quebrado ou em escrita é substituído só pela chave nova. `apps/gerenciador/src/agente/claude.ts:199`, `apps/gerenciador/src/agente/claude.ts:211`, `apps/gerenciador/src/agente/files.ts:5`
- A lixeira do Windows roda com `spawnSync` e trava o servidor enquanto dura. `apps/gerenciador/src/agente/sistema.ts:164`
- A lixeira própria usa só `renameSync`, sem copiar entre discos. Pasta em outro disco que a lixeira do sistema recusou faz a remoção falhar. No Mac, pasta em outro volume falha nas duas. `apps/gerenciador/src/agente/sistema.ts:148`, `apps/gerenciador/src/agente/sistema.ts:170`
- `update` ignora `can.update`: pede `git pull` em skill sem remoto e atualiza plugin `builtin`. `apps/gerenciador/src/agente/rpc.ts:132`, `apps/gerenciador/src/agente/scanner.ts:96`
- O ramo que abre `ms-settings:appsfeatures` ou mostra a nota de desinstalar nunca roda, porque programa sem npm não pode ser removido. `apps/gerenciador/src/agente/ops.ts:140`, `apps/gerenciador/src/agente/scanner.ts:153`
- O plano entregue à janela não leva os avisos do núcleo (PC fraco, modelos grandes, poucas estrelas, PyTorch). `apps/gerenciador/src/agente/ops.ts:76`, `packages/core/src/plan.ts:229`
- Falha no `claude plugin marketplace update` é ignorada e o `plugin update` roda mesmo assim. `apps/gerenciador/src/agente/claude.ts:225`
- Atualizar programa pelos passos de instalar usa `torch` `cpu` fixo; a pasta `repo` usa o do PC. `apps/gerenciador/src/agente/ops.ts:115`, `apps/gerenciador/src/agente/ops.ts:108`
- O `pip` de atualizar pasta monta o comando em shell com `pkgs` sem aspas. `apps/gerenciador/src/agente/ops.ts:106`
- Item `skip` por falta de comando, num sistema que o item diz suportar, ainda conta em `neededPrereqs` e pode puxar pré-requisitos. `packages/core/src/prereqs.ts:15`, `packages/core/src/plan.ts:89`
- `removeMcp` apaga a cópia guardada antes do `mcp remove`. Se o comando falha, a cópia já se perdeu. `apps/gerenciador/src/agente/claude.ts:270`
- O agente não confere se o valor do aceite é o sha256 mostrado; confia na janela. `apps/gerenciador/src/agente/rpc.ts:186`, `apps/gerenciador/src/agente/jobs.ts:116`, `apps/gerenciador/src/interface/src/features/activity/JobCard.tsx:62`
