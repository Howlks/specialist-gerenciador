# Conector MCP isolado

> Estado: planejado · Área: núcleo

## O que faz

A pessoa instala um conector MCP do catálogo com limites que ela escolhe: sem rede ou só com os endereços da lista, só com as pastas que indicar e sem as variáveis de ambiente da sessão. O comando `instalar <id> --isolar` registra o conector no Claude Code atrás de um lançador, `specialist-agent isolar`, que sobe o programa dentro desses limites. O plano mostra os limites antes da pergunta. Vale no Mac e no Linux, só pelo terminal, e só para conector `npx`. No Windows o plano recusa o isolamento. Hoje nada limita um conector: ele roda com tudo o que a IA que o abriu tem (veja "Falhas conhecidas").

## Regras

**Limites**
R1. Os limites são `rede`, `pastas` e `env`, três listas. Lista vazia ou ausente é o mais fechado: sem rede, nenhuma pasta, nenhuma variável além da lista básica (R7). Nada abre sozinho.
R2. `rede`: cada destino é `host` ou `host:porta`. `host` é um nome com letras, números, ponto e hífen, ou `localhost`; `porta` vai de 1 a 65535 e, sem ela, vale qualquer porta daquele host. `localhost` vale para `127.0.0.1` e `::1`, e o loopback só abre quando a lista o traz. Esquema (`https://`), caminho, `*` e número de IP são recusados.
R3. `pastas`: caminho que existe e é pasta; `~` vira a pasta do usuário. O caminho vale depois de resolver links simbólicos. Raiz de disco, a pasta do usuário e caminho com vírgula são recusados. Dentro da pasta e das filhas, o conector lê e grava.
R4. `env`: nomes que casam com `^[A-Za-z_][A-Za-z0-9_]*$`. O valor é copiado do ambiente que o lançador recebeu; nome que não existe lá fica de fora, sem virar variável vazia.
R5. Limite inválido é erro de uso (`cli-comandos.md` R9): lista todos os problemas de uma vez, sai com 1, nada roda e nada muda.

**Lançador**
R6. `specialist-agent isolar [--rede <lista>] [--pasta <lista>] [--env <lista>] -- <comando> [argumentos]`. As listas são separadas por vírgula; as opções com valor seguem `cli-comandos.md` R3, e o `--` encerra as opções como em R13 de lá. Sem comando depois do `--`, é erro de uso. Muda `cli-comandos.md` R1.
R7. O programa recebe só estas variáveis: `PATH` (o do lançador), `LANG`, `HOME` e `TMPDIR` (os dois apontam para a pasta temporária dele, R10), `npm_config_cache` (R20), `npm_config_offline=true`, as de proxy (R19) e as de R4. Nenhuma outra variável do lançador chega a ele nem aos processos que ele abrir.
R8. O stdin e o stdout do programa ficam ligados direto aos do lançador, para o MCP por stdio (`conector-mcp.md` R1). O lançador só escreve no stderr e sai com o código do programa. Quando o stdin fecha ou o lançador recebe sinal de término, o programa e os filhos dele morrem.
R9. Rede: o programa e os filhos dele só conectam nos destinos de `rede`. Para qualquer outro destino a conexão falha dentro do programa. Com a lista vazia, falha toda conexão, a do loopback também. Com a lista cheia, o único destino que o sistema deixa o programa abrir é o proxy do lançador (R19).
R10. Pastas: o programa só lê e grava dentro das pastas da lista, da pasta de cache do Specialist (R20) e de uma pasta temporária só dele; lê, sem gravar, as pastas de R21. Abrir qualquer outro arquivo falha, `~/.claude.json` e `~/.ssh` inclusive. A pasta de trabalho é a primeira pasta da lista; sem lista, é a pasta temporária dele, apagada na saída.
R11. Falha fechada: se o sistema não tem o mecanismo de isolamento, ou ele não consegue aplicar um dos três limites, o lançador não sobe o programa, diz a causa no stderr e sai com 1. Nunca sobe com menos limite do que o pedido.

**Plano e terminal**
R12. `buildPlan` ganha a opção `isolar: Limites | null`; sem ela o plano fica igual ao de hoje. Com ela, no item de `kind` `mcp` cujo passo é `claude mcp add ... -- <comando>`, o comando vira `claude mcp add ... -- npx -y specialist-agent isolar <opções> -- <comando>`, só com as opções de limite não vazio e com aspas duplas em caminho que tem espaço. Os limites ficam nesses argumentos, no arquivo da IA, e o inventário os mostra (`packages/core/src/node/controlador/adaptador.ts:211`); nada fica num arquivo do Specialist. No Windows, `winMcp` põe o `cmd /c` no primeiro `npx` (`plano-de-instalacao.md` R12). Muda `plano-de-instalacao.md` R1, que ganha `limites` em cada item, e R5.
R13. Com `isolar`, conector remoto (`--transport`, ou endereço no lugar do comando) sai `skip` com o motivo "conector remoto: não dá para isolar": a IA fala direto com o endereço e não há processo local. Item que não é conector MCP (skill, plugin, programa) segue sem mudança. Muda `plano-de-instalacao.md` R3.
R14. `PlanOptions` ganha `podeIsolar`, `true`, `false` ou `null`, como `hasPrereq` (`plano-de-instalacao.md` R16). `instalar` o calcula com `isolamentoDisponivel` (R18); no Windows, no Mac sem `sandbox-exec` e no Linux sem `bwrap` dá `false`. `false`: todo conector com `isolar` sai `skip` com o motivo "este sistema não tem isolamento" e o plano ganha um aviso. `null` (simulação com `--sistema`, ou sem a opção): o plano sai com os limites e o aviso "não conferi se este sistema isola".
R15. Antes de "Comandos, na ordem" e antes de qualquer pergunta (`cli-instalar.md` R7), o terminal imprime o bloco "Limites": uma linha por conector isolado, com `rede`, `pastas` e `variáveis` e a palavra "nenhuma" em cada lista vazia, e a linha "Sem limites" com o nome de cada item que não é conector. O bloco sai também com `--sim` e com `--simular`. Não muda nada no disco sem o `s` (`cli-instalar.md` R10); sem janela aberta, o terminal é quem pergunta.
R16. `--isolar` é opção de `instalar`; `--rede`, `--pasta` e `--env` valem em `instalar` com `--isolar` e em `isolar`, e sem `--isolar` em `instalar` são erro de uso. `--isolar` com `--ia cursor` ou `--ia codex` (`planejado/gerenciar-cursor-e-codex.md` R16) também: o isolamento só cobre o Claude Code. `--isolar` sozinho isola no mais fechado (R1). Nenhum `claude mcp add` nem `npm cache add` roda antes do `s` de `cli-instalar.md` R10 ou do `--sim`. Muda `cli-comandos.md` R1, R3 e R14.
R17. O conector MCP do Specialist e o agente não aceitam limites: `install_plan` e `open_in_app` não ganham parâmetro de limite, e o pedido do gerenciador segue só com ids (`gerenciador/confirmacao-na-janela.md` R16). Nenhuma IA escolhe nem afrouxa um limite.

**Mecanismo**
R18. Mecanismo, escolhido pelo sistema e sem Docker: no Mac, `sandbox-exec` com um perfil gerado a cada subida; no Linux, `bwrap` (bubblewrap) no `PATH`, com `--unshare-all` e as pastas ligadas só como R10 manda; no Windows, nenhum: `isolamentoDisponivel` devolve `{ ok: false, motivo }` e `isolar` sai com 1 (R11). No Linux, `rede` com destino na lista é erro de uso (R5), porque só a lista vazia (sem rede) tem mecanismo lá; no Mac a lista cheia vale. `SA_ISOLAMENTO=exigir` troca, nos testes, "pula sem mecanismo" por falha.
R19. Proxy (só no Mac, com `rede` não vazia): o lançador abre um proxy HTTP `CONNECT` em `127.0.0.1`, porta livre sorteada, e só ele aceita o programa. Passa o pedido se `host:porta` está na lista (R2); recusa com 403 o resto. O proxy resolve o nome ele mesmo e recusa endereço de loopback, rede local ou `link-local` quando o host não é `localhost`. Programa que ignora `HTTP_PROXY`/`HTTPS_PROXY` (os dois, em maiúsculas e minúsculas, com `NO_PROXY` vazio) fica sem rede. O proxy não grava destino nem endereço; só escreve no stderr a recusa, com o host.
R20. Pacote: com `isolar`, o conector `npx -y <pacote>@<versão exata> ...` (`planejado/seguranca-fase-2.md` R4) ganha, antes do `claude mcp add`, o passo `npm cache add <pacote>@<versão> --cache ~/.specialist-agent/conectores/cache`, com rede e fora do isolamento. O programa roda com `npm_config_cache` nessa pasta e `npm_config_offline=true`, e o `npx` não baixa nada. Sem versão exata o item sai `skip`, com o motivo "isolar pede versão exata"; comando que não é `npx` (`uvx`, `uv tool`) sai `skip` com "isolar só cobre npx".
R21. Leitura do sistema, só leitura, por sistema: no Mac, `/usr`, `/bin`, `/System`, `/Library`, `/private/etc`, `/dev`; no Linux, `/usr`, `/bin`, `/lib`, `/lib64`, `/etc/ssl`, `/etc/resolv.conf`, `/dev`, `/proc`. Em ambos, a pasta do `node` do lançador (`process.execPath`) e cada pasta do `PATH` que exista, menos a raiz e a pasta do usuário.

## Arquivos

- `packages/core/src/isolamento.ts` (novo) — tipo `Limites`, validação de R1 a R5 e de R18 (lista de rede no Linux) e montagem das opções de R12; sem acesso ao disco, porque o plano roda no navegador
- `packages/core/src/node/isolamento.ts` (novo) — confere pasta existente, links e raiz (R3)
- `packages/core/src/plan.ts:84` — `case 'cmd'` embrulha o `claude mcp add` e põe o passo de R20 (R12, R13); `:138` — `PlannedItem` ganha `limites`; `:163` — `PlanOptions` ganha `isolar` e `podeIsolar` (R14)
- `packages/cli/src/commands/isolar.ts` (novo) — o lançador (R6 a R11)
- `packages/cli/src/isolamento/` (novo) — `macos.ts` (perfil do `sandbox-exec`), `linux.ts` (argumentos do `bwrap`), `proxy.ts` (R19), `disponivel.ts` (R14, R18)
- `packages/cli/src/args.ts:9`, `:21`, `:62`, `:68` — comando, apelido `isolate`, opções com valor e opções de cada comando; `packages/cli/src/run.ts:78` — encaminha o comando
- `packages/cli/src/commands/instalar.ts:60` — lê as opções e monta `isolar` e `podeIsolar`; `packages/cli/src/install/print.ts:68` — bloco "Limites" (R15)
- `.github/workflows/isolamento.yml` (novo) — os testes por sistema, em `ubuntu-latest` (com o ajuste que libera user namespaces sem perfil do AppArmor), `macos-latest` e `windows-latest`

## Testes

- **Limites:** `packages/core/test/isolamento.test.ts` (novo) — um caso por recusa de R2 a R4 (`https://x.com`, `*.x.com`, `1.2.3.4`, porta 0 e 65536, pasta que não existe, raiz, pasta do usuário, vírgula, `1A`), todas juntas numa lista só (R5) e `rede` com destino no Linux (R18).
- **Lançador:** `packages/cli/test/isolar.test.ts` (novo), com um isolador falso e um programa de Node que imprime o ambiente — `SEGREDO` da sessão não chega; só as variáveis de R7 e as de `env` chegam; nome ausente não vira variável; o stdout traz só o do programa; o código de saída passa; fechar o stdin mata o programa; isolador indisponível sai com 1 sem subir o programa (R6 a R8, R11).
- **Proxy:** `packages/cli/test/isolar-proxy.test.ts` (novo) — `CONNECT` passa para `host:porta` da lista e dá 403 para outra porta e outro host; host que resolve para loopback ou rede local é recusado, `localhost` da lista não; nada é gravado em disco (R19).
- **Mecanismo:** `packages/cli/test/isolar-sistema.test.ts` (novo), com o mecanismo de verdade e `SA_ISOLAMENTO=exigir` — no Mac, o programa conecta por proxy em `localhost:<porta>` da lista e não em outra porta; no Mac e no Linux, sem lista, não conecta em nenhuma; lê e grava na pasta da lista e não fora dela, nem por link simbólico; `npx` sobe sem rede depois do `npm cache add`; no Windows, `isolar` sai com 1 (R9, R10, R18, R20). Nome de fora da máquina não tem teste automático.
- **Plano:** `packages/core/test/core.test.ts` — muda: com `isolar`, o passo de um conector `npx` com versão exata e o `npm cache add` antes dele (com `cmd /c` no Windows e aspas em caminho com espaço), `npx` sem versão e `uvx` em `skip`, remoto `skip`, skill igual, `podeIsolar` falso e `null`; sem `isolar` o plano é o de hoje (R12 a R14, R20).
- **Terminal:** `packages/cli/test/cli.test.ts` — o bloco "Limites" sai antes de "Comandos" e com `--simular` e `--sim`; `--rede` sem `--isolar` sai com 1; resposta diferente de `s` deixa a casa igual (`fotografar`); o esquema de `install_plan` e de `open_in_app` não traz limite (R15 a R17).

## Falhas conhecidas

- Nenhum código isola: o comando do catálogo vira `claude mcp add --scope user <nome> -- npx -y <pacote>` (`packages/core/src/plan.ts:80`, `:85`), e o programa herda as variáveis, a rede e as pastas da IA que o abre.
- A medição abre o conector sem limite e com o ambiente inteiro (`packages/core/src/node/controlador/medir.ts:16-17`).
- O catálogo não fixa versão (`data/catalogo.json:597`, `:3080`): até `planejado/seguranca-fase-2.md` R4 valer, R20 deixa em `skip` todo conector do catálogo.
- O gerenciador monta o plano só com ids (`apps/gerenciador/src/agente/ops.ts:56`): pela janela e pelo conector MCP, o conector entra sem limite.
- O catálogo só registra conector no Claude Code (`claude mcp add`); Cursor e Codex não têm esse caminho (`packages/core/src/plan.ts:85`).
- O `remnux` pede a um contêiner de Docker que trabalhe (`data/catalogo.json:7489`): o limite vale para o processo do conector, não para o contêiner.
- O lançador chega por `npx -y specialist-agent`, sem versão fixa, como o conector de hoje (`packages/core/src/controlador/roteador.ts:27`).
- suspeita: `npx --offline` sobe só com o `npm cache add` feito antes, e o `bwrap` do runner do Ubuntu pode negar user namespaces sem o ajuste do AppArmor; o teste "Mecanismo" decide, e falhando ele, a regra R20 ou R18 muda antes de construir.
- Fora desta spec: escolher os limites na janela, com `pickFolder` e o modal do plano, e levá-los no pedido do conector MCP (`gerenciador/confirmacao-na-janela.md` R16 e `gerenciador/plano-e-uso-avancado.md`).
- Fora desta spec: isolar um conector que já está registrado, no Claude Code, no Cursor e no Codex (`planejado/correcoes-antes-de-abrir.md` R1 e R2, `planejado/gerenciar-cursor-e-codex.md`).
- Fora desta spec: a medição passar pelo lançador (`nucleo/controlador-medicao-de-custo.md`).
- Fora desta spec: conector que vem dentro de plugin (`nucleo/plugin-e-marketplace.md`).
- Fora desta spec: isolamento no Windows (AppContainer ou token restrito, com programa auxiliar nativo), rede com lista de destinos no Linux (ponte entre o `bwrap` e o proxy), `uvx`, pasta só de leitura, curinga de nome e limites sugeridos pelo catálogo por item; ainda sem spec dona.
