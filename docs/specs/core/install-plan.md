# Plano de instalação

> Estado: pronto · Área: núcleo

## O que faz

Monta a lista de passos de cada item, os pré-requisitos e os avisos, para um sistema. Não executa nada: o terminal e o gerenciador recebem o plano e rodam cada um do seu jeito.

## Regras

R1. `buildPlan` resolve as dependências, calcula o `torch` (`cuda` ou `cpu`) e devolve `items`, `prereqs`, `prereqSteps`, `notices`, `warnings`, `installsClaude`.
R2. Cada item sai com `status`: `install`, `manual` ou `skip`.
R3. `skip`: o item não tem versão para o sistema (`os[sistema]` falso) ou `one` não tem comando para ele.
R4. `manual`: `open`, `info`, ou `repo` sem `all`, sem `pipLocal` e com mensagem.
R5. `cmd`: um passo `shell` por comando, na pasta base.
R6. `one`: PowerShell com `-ExecutionPolicy Bypass` no Windows; `bash -c` no Mac e no Linux. No Windows a linha usa `win`; no Mac e no Linux, `mac`.
R7. `one` com `brew` no Linux sem Homebrew vira passo manual com a instrução.
R8. `open`: no Windows usa a URL `win` (ou a `mac`, se faltar); no Mac e no Linux, a `mac` (ou a `win`). Com URL, sai um passo `open` e a mensagem "Abri a página do {nome}." seguida de `msg` ou, sem `msg`, de "Baixe e instale por lá.". Sem URL, só essa mensagem. `info`: só a `msg`.
R9. `pip`: cria a pasta, `uv venv --python 3.11 --allow-existing`, `uv pip install --torch-backend=auto <pkgs>`.
R10. `repo`: `git clone --depth 1 <url> <dir>` na pasta base, com `unlessExists` na pasta do item e `cloneOf` com a `url`. Depois, na pasta do item: `uv venv` se `venv`; `uv pip install --torch-backend=auto .` se `pipLocal`; um passo `shell` por comando `all`, com `{TORCH}` trocado. Por fim a mensagem: `msgWin` ou `msg` no Windows; `msgMac` ou `msg` no Mac e no Linux.
R11. `skilldir`: `git clone --depth 1` em `~/.claude/skills/<dir>`, com `unlessExists` nessa pasta e `cloneOf` com a `url`.
R12. No Windows, os passos `shell` de `cmd` e de `repo.all` passam por `winMcp` e `cmdQuotes`: `claude mcp add ... -- npx` ganha `cmd /c` antes do `npx` e aspas simples viram duplas. O `pip` passa só por `cmdQuotes`. A linha de `one` não passa por nenhuma.
R13. `claude plugin marketplace add` repetido no mesmo plano é pulado. O primeiro tolera erro (`lenient`).
R14. A pasta base padrão é `~/SpecialistAgent` (`BASE_DIR_NAME`).
R15. `planNotices` monta os avisos sem texto (`k` e os itens), só com os itens não pulados. Os de PC saem só com `pc` e só para itens com ambiente `app` ou `req.from`, pelo veredito: `no` ("Não rodam bem no seu PC"), `slow` ("No limite no seu PC") e `none` ("Não sei se rodam no seu PC"). `buildPlan` devolve esses avisos em `notices` e o texto em português de cada um em `warnings`, na mesma ordem; `planWarnings` dá só os textos.
R16. Sem `hasPrereq`, todo pré-requisito sai com `found: null` e nenhum conta como faltando. Os passos de pré-requisito ficam vazios, salvo o Homebrew da R20.
R17. Cada item sai com `why`: o item que puxou a dependência, ou `null` quando a pessoa o escolheu.
R18. `installsClaude` só é verdadeiro quando `hasPrereq('claude')` responde `false`. Sem `hasPrereq`, é sempre falso.
R19. `prereqs` junta o `need` dos itens não pulados (R3), na ordem `PRE_ORDER` (git, uv, node, ffmpeg, espeak, docker, claude); ids fora dela vêm no fim. `prereqSteps` só cobre os que saíram com `found: false`.
R20. No Mac, um item não pulado do tipo `one` cuja linha `mac` começa por `brew` põe o passo de instalar o Homebrew em `prereqSteps` quando `has('brew')` é falso, mesmo sem pré-requisito faltando. Sem `has`, `has('brew')` é falso.
R21. `tx` troca os textos dos passos (`TXT`) e `prereqTx` os dos pré-requisitos. `localize` troca o item só para gerar os passos: o `m` do plano continua o item original.
R22. Para todos os itens não pulados: nível de segurança `risco` (o revisado, ou o automático sem revisão) gera o aviso `risco`, o primeiro da lista ("A análise de segurança achou risco em"); `models` gera o de modelos de vários GB; `gh.estrelas` menor que `limiteEstrelas` gera o de projetos novos, com o número do catálogo no texto; `{TORCH}` em `i` ou `run` gera o da versão do PyTorch (`cuda` ou `cpu`).
R23. `{TORCH}` só é trocado nos comandos `all` do `repo`. Em `pip.pkgs` e em `cmd.c` fica literal.
R24. O plano não confere pasta nenhuma. Quem confere é o executor (`packages/cli/src/install/execute.ts:77` e `apps/gerenciador/src/agente/jobs.ts:99`), com `conferirClone`, que lê o `.git/config` sem rodar o git (num worktree ou submódulo, `.git` é um arquivo que aponta para a pasta do git; num worktree, o config é o da pasta comum, indicada pelo `commondir`): pasta do `unlessExists` que é clone do endereço de `cloneOf` (sem diferença de maiúsculas, `.git`, barra no fim ou `git@`) é usada como está, sem atualizar, e o passo é pulado; pasta que existe e não é clone desse endereço, ou não é clone, faz o passo falhar com a pasta e o endereço na mensagem, sem mexer nela.

## Arquivos

- `packages/core/src/plan.ts:69` — `itemSteps`
- `packages/core/src/node/clone.ts:61` — `conferirClone`, a pasta que já existe no lugar do clone
- `packages/core/src/plan.ts:160` — `planNotices`; `:181` — `planWarnings`
- `packages/core/src/plan.ts:246` — `buildPlan`
- `packages/core/src/prereqs.ts:12` — `neededPrereqs`; `:47` — `prereqSteps`
- `packages/core/src/catalog.ts:201` — `isNew`; `:204` — `securityLevel`
- `packages/core/src/types.ts:132` — tipo `Step`
- `packages/cli/src/install/print.ts:63` — o terminal mostra os `warnings`

## Testes

- `packages/core/test/core.test.ts:130` — plano por sistema, `repo` com `unlessExists` e `msgWin`/`msgMac`, marketplace repetido, `cmd /c` no Windows, `{TORCH}`, `why`, ordem dos pré-requisitos, `installsClaude`, Homebrew no Mac
- `packages/core/test/plano-de-instalacao.test.ts` — item pulado por falta de comando não puxa pré-requisito (R19); avisos de risco, `none`, PyTorch e projeto novo com o limite do catálogo, sem itens pulados (R15, R22)
- `packages/core/test/plano-de-instalacao.test.ts` — `cloneOf` em `repo` e `skilldir` (R10, R11); `packages/core/test/pasta-do-clone.test.ts`, `packages/cli/test/pasta-do-clone.test.ts` e `apps/gerenciador/tests/agente/plano-de-instalacao.test.ts` — pasta existente de outro endereço falha sem mudar, clone do mesmo endereço é usado, também num worktree e num submódulo (R24)
- Sem teste para `found: null` (R16).

## Falhas conhecidas

- Nenhum passo fixa commit, versão ou hash: o clone pega o HEAD e os comandos `npx`/`uvx` pegam a última versão (`packages/core/src/plan.ts:118`, `:128`).
- Clone do mesmo endereço que já existe é reaproveitado sem atualizar e sem conferir se está inteiro nem em que commit está (`packages/core/src/node/clone.ts:61`).
- A pasta base do gerenciador é um literal `'SpecialistAgent'` (`apps/gerenciador/src/agente/env.ts:63`), não o `BASE_DIR_NAME` do núcleo.
