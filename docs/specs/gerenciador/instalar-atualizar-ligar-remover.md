# Instalar, atualizar, ligar, desligar e remover

> Estado: pronto · Área: gerenciador

## O que faz

Monta os passos de cada ação e põe na fila. O plano de instalar vem do núcleo (`packages/core/src/plan.ts`). As outras ações dependem do tipo da coisa instalada.

## Regras

R1. Instalar: o primeiro passo cria a pasta base. Depois vêm os pré-requisitos que faltam e, por item, um cabeçalho e os passos dele. Item sem versão para o sistema (`skip`) fica fora.
R2. Passo com `sudo` ou com o instalador do Homebrew não roda na janela: vira "copie e rode no terminal".
R3. `plan` devolve o plano sem as funções, para a janela mostrar antes de confirmar. Leva itens, pré-requisitos, `torch` e pasta base.
R4. Atualizar plugin: `claude plugin marketplace update <mkt>` (3 min) e `claude plugin update <id> --json` (5 min). Marketplace `builtin` e `skills-dir` pulam o primeiro. Se o primeiro falha (ou falta o `claude`), o passo falha com a saída dele e o `plugin update` não roda.
R5. Se o marketplace pedir para rodar um comando, a tarefa para e mostra o comando e o sha256. Com o aceite, roda de novo com `--accept-command <valor>`. Sem o aceite, o passo falha.
R6. Atualizar skill: `git -C <pasta real> pull --ff-only`. Pasta com remoto: `git -C <pasta> pull --ff-only`, sem resolver o link. Depois, item `pip`: `uv pip install --upgrade --torch-backend=auto <pkgs>`; item `repo`: os passos `shell` e `exec` que não são `git` do item, com o `torch` do PC.
R7. Atualizar programa: `npm install -g <pacote>@latest` (npm) ou os passos de instalar do item, com `torch` `cpu`.
R8. Antes de atualizar, o agente guarda a versão em uso (veja `voltar-ignorar-novidades.md`).
R9. Ligar e desligar plugin: `claude plugin enable|disable <id> --json`. Sem o `claude`, grava `enabledPlugins[id]` em `~/.claude/settings.json`.
R10. Desligar skill: move a pasta para `~/.specialist-agent/disabled/skills`. Ligar: move de volta. Se o destino já existe, o passo falha. Em outro disco, a pasta é copiada para uma pasta oculta ao lado do destino (`.<nome>.<pid>.<n>.sa-movendo`, que não aparece na lista de skills), troca de nome e só então a origem sai; se a cópia falha, nada fica no destino, a origem fica inteira e a tentativa seguinte não encontra destino ocupado (`mover`, veja `nucleo/controlador-biblioteca.md`, R7). Se a pasta foi inteira para o destino mas a origem não saiu (no Windows, um terminal aberto nela), o passo falha com uma linha no log, em português ou em inglês, que diz que a skill está inteira no destino e pede para apagar a origem à mão.
R11. Desligar conector: guarda a configuração em `~/.specialist-agent/disabled/mcp.json` (modo 600 no Mac e no Linux) e roda `claude mcp remove <nome> -s user`. Se o comando falhar, a cópia guardada é desfeita. Ligar: `claude mcp add-json -s user <nome> <json>` e tira a cópia.
R12. Sem o `claude`, ligar e desligar conector editam `mcpServers` em `~/.claude.json`.
R13. Remover plugin: `claude plugin uninstall <id> --json`. Conector: tira a cópia guardada e roda `claude mcp remove`. Skill e pasta: lixeira. Pasta da pasta base só pode ser removida (`can.remove`) ou atualizada (`can.update`) quando está ligada a um item do catálogo; as outras ficam sem os botões, mesmo um repositório git com remoto. npm: `npm uninstall -g`.
R14. Programa sem npm pode ser removido, sem nada apagado pelo agente: no Windows, um passo abre a lista de programas (`ms-settings:appsfeatures`) e uma nota diz o que fazer; no Mac (arrastar para o Lixo) e no Linux (gerenciador de programas ou de pacotes), só a nota, que não diz que abriu nada. A confirmação na janela segue o sistema: só a do Windows diz que abre a lista, e a de programa do npm cita `npm uninstall -g`. "Já tenho": só tira a marca.
R15. O último passo de toda remoção tira o item do `registry.json`. Ele só roda se os passos antes dele, no mesmo item, deram certo. Coisa sem item do catálogo não muda o `registry.json`.
R16. Lixeira: Windows pela Lixeira do sistema (PowerShell), só quando ela guarda o item; com o disco que não é fixo, a Lixeira desligada no disco ou por política, a configuração dela que não deu para ler ou o item do tamanho dela ou maior, nada é apagado e a pasta vai direto para a pasta própria; Linux por `gio trash`; Mac por `~/.Trash`. Se falhar, a pasta vai para `~/.specialist-agent/lixeira/<data>-<nome>`. Essa pasta própria só troca de nome, nunca copia: com o item em outro disco, ele vai para `.sa-lixeira/<data>-<nome>` ao lado dele, no mesmo disco (nome com ponto: fica fora da lista), e a remoção dá certo na hora, sem ocupar o disco do sistema. Se a troca de nome falha (no Windows, um programa aberto na pasta), a remoção falha e nada é mexido. Quando a pasta fica na pasta própria ou na `.sa-lixeira`, o passo dá certo e deixa no log da tarefa uma linha de aviso (`!`) com o caminho onde ela ficou, que diz para apagar de lá para liberar o espaço; a confirmação de remover pasta avisa que isso pode acontecer e que a tarefa diz onde. Enquanto a lixeira espera o PowerShell ou o `gio`, o agente continua respondendo.
R17. `toggle`, `remove` e `update` de coisa sem a permissão da ação (`can`) devolvem `null` e nada entra na fila; num `update` com várias coisas, as sem `can.update` ficam de fora.
R18. Antes de mudar `~/.claude.json`, `~/.claude/settings.json` ou `disabled/mcp.json`, o agente lê o arquivo. Se ele não pode ser lido, o passo falha com uma linha no log que cita o caminho, nada é gravado e o conector ou o plugin fica como estava. Antes de regravar os dois primeiros, guarda a cópia `<arquivo>.sa-bak` (veja `arquivos-no-disco.md`, R7 e R11). Se outro programa grava no arquivo entre a leitura e a gravação, a mudança é refeita sobre o arquivo novo (R12 de lá).

## Arquivos

- `apps/gerenciador/src/agente/ops.ts:56` — plano de instalar
- `apps/gerenciador/src/agente/ops.ts:91` — passos de atualizar, ligar, desligar e remover
- `apps/gerenciador/src/agente/claude.ts:224` — plugin; `:257` — skill; `:266` — conector; `:214` — `~/.claude.json` sem o `claude`
- `apps/gerenciador/src/agente/sistema.ts:227` — lixeira; `:102` — o script da Lixeira do Windows; `:213` — pasta própria e `.sa-lixeira`
- `apps/gerenciador/src/agente/rpc.ts:129` — chamadas `plan`, `install`, `update`, `toggle`, `remove`
- `apps/gerenciador/src/agente/scanner.ts:70` — permissões (`can`) de cada tipo
- `apps/gerenciador/src/interface/src/state/derived.ts:103` — o texto da confirmação de remover, por tipo e por sistema
- `apps/gerenciador/src/agente/jobs.ts:191` — fila: passo que falha pula o resto do item

## Testes

- `apps/gerenciador/tests/agente/core.test.ts` — desligar skill e conector e devolver igual; passo com senha vira "copie e rode"; plano em inglês; `:384` — arquivo ilegível não é regravado, cópia `.sa-bak` e `disabled/mcp.json` com modo 600 (R11, R18).
- `apps/gerenciador/tests/agente/gravacao-atomica.test.ts` — mover a pasta da skill para outro disco com cópia que falha no meio, a cópia em andamento fora da lista de pastas, e a origem que não sai depois da cópia, com a linha do log nos dois idiomas (R10).
- `apps/gerenciador/tests/agente/agente.test.ts:219` — com a lixeira esperando o sistema, as outras chamadas respondem (R16).
- `apps/gerenciador/tests/agente/pasta-base-e-remocao.test.ts` — com a pasta em outro disco, no Linux e no Mac, ela vai para a `.sa-lixeira` ao lado, sem cópia; pasta em uso não é mexida; a Lixeira do Windows confere disco, política, configuração e tamanho antes de apagar; a lixeira devolve onde a pasta ficou, e o passo de remover põe no log, nos dois idiomas, a linha com esse caminho (R16); pasta da base fora do catálogo, até repositório com remoto, sem `can.remove` nem `can.update` (R13); programa sem npm removível, com os passos e as notas de cada sistema (R14); `update` sem `can.update` não entra na fila (R17).
- `apps/gerenciador/tests/interface/pasta-base-e-remocao.test.ts` — a confirmação de remover programa em cada sistema e idioma (R14).
- `apps/gerenciador/tests/interface/app.test.tsx` — instalar pelo Descobrir até a Fila; ligar e desligar com o item ocupado.
- `apps/gerenciador/tests/agente/status-e-versoes.test.ts` — marketplace que não se atualizou para antes do `plugin update` (R4).
- Sem teste para `toggle` e `remove` com `can` falso nem para remoção que falha antes de tirar do `registry.json`.

## Falhas conhecidas

- Nada é fixado por commit ou hash: instalar e atualizar pegam o HEAD do repositório de terceiros. O selo de segurança não bloqueia nada aqui.
- O plano entregue à janela não leva os avisos do núcleo (PC fraco, modelos grandes, poucas estrelas, PyTorch). `apps/gerenciador/src/agente/ops.ts:78`, `packages/core/src/plan.ts:229`
- Atualizar programa pelos passos de instalar usa `torch` `cpu` fixo; a pasta `repo` usa o do PC. `apps/gerenciador/src/agente/ops.ts:117`, `apps/gerenciador/src/agente/ops.ts:110`
- O `pip` de atualizar pasta monta o comando em shell com `pkgs` sem aspas. `apps/gerenciador/src/agente/ops.ts:108`
- Item `skip` por falta de comando, num sistema que o item diz suportar, ainda conta em `neededPrereqs` e pode puxar pré-requisitos. `packages/core/src/prereqs.ts:15`, `packages/core/src/plan.ts:89`
- Fora da tarefa, nada mostra a pasta própria nem as `.sa-lixeira`: depois que o log da tarefa sai da Fila, a pessoa não tem onde ver o que ficou guardado ali, e nada limpa essas pastas (veja `arquivos-no-disco.md`). A confirmação de remover skill não avisa que a pasta pode ir para lá. `apps/gerenciador/src/agente/ops.ts:154`, `apps/gerenciador/src/agente/rpc.ts:98`
- `removeMcp` apaga a cópia guardada antes do `mcp remove`. Se o comando falha, a cópia já se perdeu. `apps/gerenciador/src/agente/claude.ts:298`
- O agente não confere se o valor do aceite é o sha256 mostrado; confia na janela. `apps/gerenciador/src/agente/rpc.ts:202`, `apps/gerenciador/src/agente/jobs.ts:166`, `apps/gerenciador/src/interface/src/features/activity/JobCard.tsx:62`
