# Plano de instalação

> Estado: pronto · Área: núcleo

## O que faz

Monta a lista de passos de cada item, os pré-requisitos e os avisos, para um sistema. Não executa nada: o terminal e o gerenciador recebem o plano e rodam cada um do seu jeito.

## Regras

R1. `buildPlan` resolve as dependências, calcula o `torch` (`cuda` ou `cpu`) e devolve `items`, `prereqs`, `prereqSteps`, `warnings`, `installsClaude`.
R2. Cada item sai com `status`: `install`, `manual` ou `skip`.
R3. `skip`: o item não tem versão para o sistema (`os[sistema]` falso) ou `one` não tem comando para ele.
R4. `manual`: `open`, `info`, ou `repo` sem `all`, sem `pipLocal` e com mensagem.
R5. `cmd`: um passo `shell` por comando, na pasta base.
R6. `one`: PowerShell com `-ExecutionPolicy Bypass` no Windows; `bash -c` no Mac e no Linux.
R7. `one` com `brew` no Linux sem Homebrew vira passo manual com a instrução.
R8. `open`: passo `open` com a página e uma mensagem. `info`: só a mensagem.
R9. `pip`: cria a pasta, `uv venv --python 3.11 --allow-existing`, `uv pip install --torch-backend=auto <pkgs>`.
R10. `repo`: `git clone --depth 1` na pasta base (pulado se a pasta já existe), venv e `uv pip install .` opcionais, comandos `all` com `{TORCH}` trocado, mensagem por sistema.
R11. `skilldir`: `git clone --depth 1` em `~/.claude/skills/<dir>` (pulado se já existe).
R12. No Windows, aspas simples viram duplas e `claude mcp add ... -- npx` ganha `cmd /c` antes do `npx`.
R13. `claude plugin marketplace add` repetido no mesmo plano é pulado. O primeiro tolera erro (`lenient`).
R14. A pasta base padrão é `~/SpecialistAgent`.
R15. Avisos: não roda ou roda no limite neste PC, baixa modelos de vários GB, projeto com menos de `limiteEstrelas`, versão do PyTorch.
R16. Sem `hasPrereq`, todo pré-requisito sai com `found: null` e sem passos.

## Arquivos

- `packages/core/src/plan.ts:69` — `itemSteps`
- `packages/core/src/plan.ts:145` — `planWarnings`
- `packages/core/src/plan.ts:201` — `buildPlan`
- `packages/core/src/types.ts:132` — tipo `Step`

## Testes

- `packages/core/test/core.test.ts` — plano por sistema, marketplace repetido, `cmd /c` no Windows

## Falhas conhecidas

- Nenhum passo fixa commit, versão ou hash: o clone pega o HEAD e os comandos `npx`/`uvx` pegam a última versão (`packages/core/src/plan.ts:118`, `:128`).
- Pasta que já existe é reaproveitada sem atualizar e sem conferir o que há dentro (`unlessExists`, `packages/core/src/plan.ts:118`).
- O selo de segurança (`seg`) não entra no plano: item em `risco` gera o mesmo plano de um item `ok`.
