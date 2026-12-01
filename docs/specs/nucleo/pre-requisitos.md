# Pré-requisitos

> Estado: pronto · Área: núcleo

## O que faz

Descobre quais programas faltam no computador para os itens escolhidos (Git, uv, Node.js, FFmpeg, eSpeak NG, Docker, Claude Code) e monta os passos para instalar cada um, por sistema. O que o terminal faz depois dos passos e a simulação de outro sistema estão em `cli-instalar.md` (regras R5 e R22 de lá); a ferramenta MCP, em `conector-mcp.md`.

## Regras

R1. A ordem é fixa: `git`, `uv`, `node`, `ffmpeg`, `espeak`, `docker`, `claude`. Ids fora da lista vão para o fim.
R2. Só conta o `need` dos itens que têm versão para o sistema. No plano, também fica fora o item `one` sem comando para o sistema (item pulado).
R3. `hasPrereq` devolve `true`, `false` ou `null` (não sabe checar).
R4. Checagem: `where` no Windows; `command -v` no Mac e no Linux.
R5. Exceções: eSpeak no Windows é a pasta `%ProgramFiles%\eSpeak NG`; Git no Mac é `git --version` com saída 0.
R6. Windows: `git`, `node`, `ffmpeg` e `docker` por `winget install -e --id <pacote>`. Sem `winget`, cada um vira passo manual com o texto `noWinget`.
R7. Windows: `uv` por `irm https://astral.sh/uv/install.ps1 | iex`; `claude` por `irm https://claude.ai/install.ps1 | iex`; `espeak` abre a página de releases e fica manual.
R8. Mac: instala o Homebrew se faltar e algum passo precisar dele. Depois `brew install`. Docker por `brew install --cask`. `claude` por `curl ... | bash`.
R9. Linux: `brew` se existir; senão `apt-get`, `dnf`, `pacman` ou `zypper`, com `sudo` quando não é root.
R10. Linux sem root e sem `sudo`, ou sem gerenciador conhecido: passo manual, com os rótulos de todos os ids do comando único (R17).
R11. Linux: `uv` e `claude` pelos instaladores oficiais (`curl | sh`). Docker abre o guia e fica manual, com o texto `dockerLinux`.
R12. A nota "Abra o Docker Desktop uma vez" sai só no Windows com `winget` e no Mac, depois do passo do Docker.
R13. Os textos dos passos podem ser trocados por outro idioma (`env.tx`).
R14. No plano, só o pré-requisito com `found: false` gera passo. Com `null`, não gera passo nem aviso; o plano do terminal mostra `?` ao lado dele.
R15. Os rótulos dos passos vêm do campo `prerequisitos` do catálogo; sem ele, de `PRE_LABELS`; sem os dois, do id.
R16. Se o `claude` falta, o plano sai com `installsClaude` ligado.
R17. Linux: `git`, `node` (`nodejs npm`), `ffmpeg` e `espeak` vão num comando só, com os rótulos de todos juntos.
R18. Id sem instalador conhecido vira passo manual "Instale o <rótulo> antes de usar", em qualquer sistema.
R19. O comando `pc` do terminal lista todos os ids de R1 com ✓ ou ✗.

## Arquivos

- `packages/core/src/prereqs.ts:12` — `neededPrereqs`
- `packages/core/src/prereqs.ts:47` — `prereqSteps`
- `packages/core/src/node/prereqs.ts:21` — `hasPrereq`
- `packages/core/src/plan.ts:260` — rótulos, `missing` e `installsClaude` no plano
- `packages/cli/src/install/print.ts:56` — marca ✓, ✗ ou ? no plano do terminal
- `packages/cli/src/commands/pc.ts:26` — linha "Ferramentas" do comando `pc`

## Testes

- `packages/core/test/core.test.ts:192` — ordem, Windows com e sem winget, `installsClaude`, Mac com e sem Homebrew, Linux com apt e `sudo`, Linux como root sem `sudo`, R2
- `packages/core/test/pre-requisitos.test.ts` — Linux sem `sudo` e sem gerenciador conhecido: passo manual com o rótulo de todos (R10)
- `packages/core/test/plano-de-instalacao.test.ts` — item pulado por falta de comando não puxa pré-requisito (R2)
- `packages/cli/test/cli.test.ts:100` — simulação de Linux, Mac e Windows
- Sem teste: R12 (nota do Docker), R14, R18, R19.

## Falhas conhecidas

- Os instaladores de `uv`, `claude` e Homebrew rodam direto da internet, sem hash (`packages/core/src/prereqs.ts:61`, `:62`, `:73`, `:80`, `:101`, `:102`).
- No terminal, falha num passo de pré-requisito não interrompe a instalação (veja `cli-instalar.md`).
- O comando `pc` mostra `null` (não sei checar) como ✗, igual a ausente (`packages/cli/src/commands/pc.ts:26`).
- A ficha do item mostrada para outro sistema supõe o `brew` presente (`packages/cli/src/commands/catalogo.ts:131`). Falta a spec desse comportamento.
