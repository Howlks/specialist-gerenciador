# Sobreposição entre projetos

> Estado: planejado · Área: núcleo

## O que faz

`specialist-agent sobreposicao` lê a pasta global de cada IA e os projetos do computador e mostra três coisas: a mesma skill, agente, comando ou conector copiada em vários lugares, versões diferentes do mesmo item e itens com nomes diferentes que fazem a mesma coisa. Cada grupo traz quantos tokens sobram por conversa, o uso dos últimos 30 dias e uma sugestão de como deixar um só. Só lê e só sugere: não muda nenhuma pasta, nem a de projeto.

## Regras

**O comando**
R1. `sobreposicao` (apelidos `sobreposição`, `overlap`, `duplicados`) aceita `--ia` (um id de `IAS`, hoje `claude`, `cursor` e `codex`, ou `todas`; sem ela, as IAs presentes) e `--pasta <caminho>` (`--folder`). Não recebe argumento posicional (como `contexto`, `nucleo/cli-comandos.md` R8) nem outra opção. Só lê: não grava, não faz pedido de rede, não pergunta e sai com 0 mesmo com achados. `--pasta` que não é pasta dá erro e saída 1; `--ia` inválida segue `lerIa`.
R2. Sem nenhuma IA presente, mostra o aviso de `contexto` e sai com 0.

**Onde procura**
R3. Projetos lidos, na ordem e sem repetir: a pasta atual e as chaves de `projects` do `.claude.json` (`pastasClaude`, que respeita `CLAUDE_CONFIG_DIR`) que são pastas. Com `--pasta`, só ela e cada subpasta direta dela, menos as que começam com `.` e `node_modules`. A pasta do usuário nunca é projeto. No máximo 200: o resto fica de fora e o terminal diz quantos.
R4. Cada projeto passa pelo `inventario` de cada IA, com `amb.projeto` igual à pasta, e só entram os itens de `escopo` `projeto`. Os da máquina entram de uma leitura com `projeto: null`, só os de `escopo` `usuario`. Entram os tipos `skill`, `agente`, `comando` e `mcp`, ligados ou desligados. Ficam fora o que está na biblioteca (`naBiblioteca`), plugin, regra, instruções e o que `protegido` marca.
R5. A análise é por IA: itens de IAs diferentes nunca formam grupo. Dois itens com o mesmo caminho real (link simbólico, projeto que é a própria pasta global) contam como um.

**Comparar**
R6. O conteúdo vira um SHA-256. Skill: os arquivos da pasta, menos nomes que começam com `.` e `node_modules`, pelo caminho relativo em ordem e pelos bytes. Agente e comando: o arquivo. Conector: o `descricao` (comando, argumentos ou endereço); `env`, `headers` e tokens nunca são lidos. Arquivo `.md .txt .py .js .mjs .ts .sh .ps1 .json .yaml .yml .html .css .csv` conta sem BOM e com CRLF igual a LF. Skill com mais de 200 arquivos ou 5 MiB fica `comparavel: false`.
R7. `copia`: mesmo tipo e mesmo `nome` (sem diferença de maiúsculas) em 2 ou mais lugares, todos `comparavel` e de conteúdo igual.
R8. `versoes`: mesmo tipo e nome em 2 ou mais lugares, com conteúdo diferente ou algum não `comparavel`. Cada item traz `mtime` (o maior dos arquivos; `null` no conector). `maisNovo` é o de maior `mtime` (empate: o primeiro pelo caminho). `diferem`, por item, lista os arquivos (caminho relativo) que faltam de um lado ou mudam em relação ao `maisNovo`; no conector, os dois `descricao`.
R9. `parecidos`: tipos `skill`, `agente` e `comando`, nomes diferentes, cada `descricao` com 8 ou mais `termos` (`packages/core/src/controlador/ranking.ts:33`, sem repetição) e Jaccard de 0,6 ou mais. Conector: nomes diferentes e o mesmo `descricao`. O grupo é o conjunto ligado por esses pares e traz todos os itens dos nomes; `similaridade` é o menor Jaccard entre dois nomes do grupo (1 no conector). Vale também para itens no mesmo lugar.

**Custo e uso**
R10. O `custo` do item é o `custo` do inventário (ou `tokens`, sem ele). A conversa global carrega os itens ligados da máquina; a de um projeto, esses e os ligados dele. `sobra` do grupo é o maior, entre essas conversas, de (soma dos `custo` dos itens do grupo que ela carrega) menos (o maior deles); vale 0 quando carrega um só. Item desligado não pesa.
R11. `usos30`, por nome, soma os últimos 30 dias (hoje incluso, dia local) de `usage.json` (`gerenciador/uso.md` R5): `skill:<nome>` e `cmd:<nome>` na skill, `agent:<nome>` no agente, `cmd:<nome>` no comando, `mcp:<nome>` no conector. Só o Claude Code tem uso: Cursor e Codex, e índice ausente ou ilegível, dão `null`. O comando não reindexa nem grava. Cópias do mesmo nome mostram o mesmo número.

**Sugerir**
R12. Cada grupo traz `sugestao`. `copia` com item global e de projeto: `usar-a-global` (tirar a de cada projeto, listando as pastas). `copia` só em projetos: `subir-para-global`. `copia` só global: `manter-uma`, com `comando` `specialist-agent biblioteca guardar <id> --ia <ia>` do primeiro item global ligado e gerenciável, se sobrar outro global ligado; senão sem `comando`. `versoes`: `escolher-versao`. `parecidos`: `ver-se-fazem-o-mesmo`, com `maisUsado` igual ao nome de maior `usos30`, só se for maior que 0 e único; senão `null`. Nenhuma sugestão tem comando que mude pasta de projeto.
R13. A saída nunca traz `env`, `headers` nem token. Em cada palavra do `descricao` de conector, `https://usuario:senha@host/p?k=v#f` vira `https://host/p` e o valor depois de `=` vira `…` (`--token=abc` vira `--token=…`).
R14. Grupos em ordem de `sobra` maior, depois `copia`, `versoes`, `parecidos`, depois nome. O terminal mostra, por IA, o número de projetos lidos e, por grupo, tipo, nome, `~sobra` tokens por conversa, uma linha por lugar (`global` ou `projeto <pasta>`, `~tokens`, `desligado`), o uso e a sugestão. Sem grupo: `Nenhuma sobreposição`. Termina dizendo que nada foi mudado.

## Arquivos

- `packages/core/src/controlador/sobreposicao.ts` (novo) — puro, roda no navegador: tipos, `copia`, `versoes`, `parecidos`, `sobra` e `sugestao` (R7 a R10, R12, R14)
- `packages/core/src/node/controlador/sobreposicao.ts` (novo) — `analisarSobreposicao({ home, env, os, ias, pasta, agora })`: descobre projetos, chama `criarControlador` por projeto, calcula os SHA-256 e o `mtime` (R3 a R6, R8, R13)
- `packages/core/src/node/controlador/uso.ts` (novo) — lê `usage.json` por chave e dia (R11); é o arquivo que `planejado/conselheiro.md` R11 cria (entra antes); esta spec o amplia
- `packages/core/src/node/controlador/controlador.ts:139` — `universo`, base da leitura (R4)
- `packages/cli/src/commands/sobreposicao.ts` (novo) — o comando e o texto (R1, R2, R14); `packages/cli/src/args.ts:11` — comando e apelidos; `:29` — opção `pasta`; `:62` — valor de `pasta`; `:68` — opções do comando; `packages/cli/src/run.ts:54` — distribuição; `packages/cli/src/help.ts:30` — ajuda
- Specs que mudam junto: `nucleo/cli-comandos.md` R1, R3, R8 e R14; `gerenciador/uso.md` ganha esta leitura em Arquivos. `gerenciador/escanear-instalados.md` e `nucleo/controlador-biblioteca.md` não mudam.

## Testes

- **Achar e comparar:** `packages/core/test/sobreposicao.test.ts` (novo), na casa de `packages/core/test/casa-falsa.ts` com projetos extras: a mesma skill na máquina e em 2 projetos, com CRLF numa cópia, dá um `copia` com `usar-a-global`; sem a global, `subir-para-global`; um arquivo mudado dá `versoes` com `maisNovo` (por `utimesSync`) e `diferem`; 201 arquivos dão `comparavel: false` (R3 a R9, R12).
- **Parecidos e conectores:** o mesmo arquivo — duas descrições com 9 termos e Jaccard 0,6 dão `parecidos`; com 7 termos ou Jaccard 0,5, não; conector de mesmo nome e `@latest` contra versão fixa dá `versoes`; nomes diferentes e mesmo comando dá `parecidos`; endereço com `?token=` e `--token=abc` saem limpos (R9, R13).
- **Onde e por IA:** o mesmo arquivo — projeto que não existe, a pasta do usuário, link simbólico, 201 projetos (200 lidos e `foraDoLimite: 1`), `--pasta` no lugar da lista; `~/.cursor/skills/x` e `~/.claude/skills/x` dão grupo só no Cursor; item guardado na biblioteca e o roteador não entram (R3 a R5).
- **Custo e uso:** o mesmo arquivo — `sobra` com 2 projetos e uma global; item desligado pesa 0; `usos30` com um `usage.json` falso, `null` no Cursor e sem o arquivo, e `maisUsado` só com maior único; `fotografar` da casa igual antes e depois, com `fetch` trocado por um que falha (R1, R10, R11).
- **Terminal:** `packages/cli/test/sobreposicao.test.ts` (novo), por `main.ts` com `HOME` falso como `packages/cli/test/controlador.test.ts`: apelidos, saída 0 com achados, `Nenhuma sobreposição`, ordem dos grupos, `--pasta` inexistente e argumento posicional saem com 1, `--todos` é recusado (R1, R2, R14).

## Falhas conhecidas

- Nada compara itens hoje: dois itens do mesmo id só ganham o sufixo `#2` (`packages/core/src/node/controlador/controlador.ts:146-151`), e o item de projeto leva o mesmo id em qualquer projeto (`packages/core/src/node/controlador/adaptador.ts:64`), por isso o grupo guarda a pasta do projeto à parte.
- O gerenciador só enxerga a pasta global: skills e conectores de projeto não aparecem (`apps/gerenciador/src/agente/scanner.ts:76`, `gerenciador/escanear-instalados.md`, Falhas conhecidas).
- O uso é por nome, sem lugar (`apps/gerenciador/src/agente/usage.ts:35`): duas cópias do mesmo nome não se separam pelo uso.
- suspeita: `sobra` conta as duas cópias de mesmo nome como carregadas; se a IA usar só uma, é um teto, não o gasto.
- suspeita: `mtime` muda ao copiar a pasta, então `maisNovo` é uma pista, não prova de versão.
- suspeita: o `descricao` do conector junta comando e argumentos (`packages/core/src/node/controlador/adaptador.ts:211`); segredo em argumento separado (`--token abc`) não é visto por R13.
- Agente e comando em subpasta além do 4º nível não são vistos (`packages/core/src/node/controlador/arquivos.ts:75`). Cada pasta de worktree do mesmo repositório conta como um projeto.
- Fora desta spec: aplicar a consolidação (tirar ou mover pasta de projeto, com confirmação na janela), tela no gerenciador e ferramenta no conector MCP. Dona: spec própria, depois de `planejado/correcoes-antes-de-abrir.md`.
- Fora desta spec: cópia entre IAs diferentes (cada IA precisa da dela), skill de plugin contra skill solta e projetos do Cursor e do Codex que o Claude Code nunca abriu (só entram pela pasta atual ou por `--pasta`).
