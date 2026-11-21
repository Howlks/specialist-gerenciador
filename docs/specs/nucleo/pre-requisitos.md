# Pré-requisitos

> Estado: pronto · Área: núcleo

## O que faz

Descobre quais programas faltam no computador para os itens escolhidos (Git, uv, Node.js, FFmpeg, eSpeak NG, Docker, Claude Code) e monta os passos para instalar cada um, por sistema.

## Regras

R1. A ordem é fixa: `git`, `uv`, `node`, `ffmpeg`, `espeak`, `docker`, `claude`. Ids fora da lista vão para o fim.
R2. Só conta o `need` dos itens que têm versão para o sistema.
R3. `hasPrereq` devolve `true`, `false` ou `null` (não sabe checar).
R4. Checagem: `where` no Windows; `command -v` no Mac e no Linux.
R5. Exceções: eSpeak no Windows é a pasta `%ProgramFiles%\eSpeak NG`; Git no Mac é `git --version` com saída 0.
R6. Windows: `git`, `node`, `ffmpeg` e `docker` por `winget install -e --id <pacote>`. Sem `winget`, vira passo manual.
R7. Windows: `uv` por `irm https://astral.sh/uv/install.ps1 | iex`; `claude` por `irm https://claude.ai/install.ps1 | iex`; `espeak` abre a página de releases e fica manual.
R8. Mac: instala o Homebrew se faltar e algum passo precisar dele. Depois `brew install`. Docker por `brew install --cask`. `claude` por `curl ... | bash`.
R9. Linux: `brew` se existir; senão `apt-get`, `dnf`, `pacman` ou `zypper`, com `sudo` quando não é root.
R10. Linux sem root e sem `sudo`, ou sem gerenciador conhecido: passo manual.
R11. Linux: `uv` e `claude` pelos instaladores oficiais (`curl | sh`). Docker abre o guia e fica manual.
R12. O Docker sempre leva a nota "abra o Docker Desktop uma vez".
R13. Os textos dos passos podem ser trocados por outro idioma (`env.tx`).

## Arquivos

- `packages/core/src/prereqs.ts:12` — `neededPrereqs`
- `packages/core/src/prereqs.ts:47` — `prereqSteps`
- `packages/core/src/node/prereqs.ts:21` — `hasPrereq`

## Testes

- `packages/core/test/core.test.ts` — passos por sistema, sem winget, Linux sem sudo

## Falhas conhecidas

- Os instaladores de `uv`, `claude` e Homebrew rodam direto da internet, sem hash (`packages/core/src/prereqs.ts:60`, `:72`, `:100`).
- No terminal, falha num passo de pré-requisito não interrompe a instalação (veja `cli-instalar.md`).
