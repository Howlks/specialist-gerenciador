# CLI: pro

> Estado: parcial · Área: núcleo

## O que faz

`specialist-agent pro instalar` baixa packs de um repositório privado e copia agentes e skills para o projeto aberto. O código existe e está desligado: o comando sem argumento diz que o Pro ainda não abriu.

## Regras

R1. O dono do repositório é decidido no build: só existe quando `pro.ligado` é `true` e `apoio.githubSponsors` é uma conta válida em `data/config.json`.
R2. O repositório é `<dono>/specialist-agent-pro`. A variável `SPECIALIST_PRO_REPO` (`dono/repositorio`) substitui.
R3. `pro` sem argumento: mostra "ainda não disponível", o link de apoio e sai com 0.
R4. `pro <outra coisa>`: mensagem de uso e saída 1.
R5. `pro instalar` exige Git. Sem Git: saída 1.
R6. Clona com `git clone --depth 1` em `~/.specialist-agent/pro`. Se já existe, `git pull --ff-only`.
R7. Sem acesso ou sem internet com cópia local: usa a cópia e avisa. Sem cópia: explica como receber acesso e sai com 1.
R8. Pack é cada pasta de `packs/` com `agents/` ou `skills/`.
R9. Sem nome e em terminal interativo: lista os packs e pergunta quais. Sem terminal: pede o nome.
R10. Copia para `<pasta atual>/.claude/`. Avisa quando a pasta atual é a pasta pessoal.
R11. Arquivo igual é pulado. Arquivo diferente: pergunta (sim, não, todos, pular todos). Sem terminal, nunca substitui.
R12. `--sim` pula a pergunta "Continuar?", não a de substituir.

## Arquivos

- `packages/cli/src/commands/pro.ts:142` — `runPro`
- `packages/cli/src/pro/repo.ts:25` — `proRepo`; `:46` — `syncProRepo`
- `packages/cli/src/pro/dono.ts:10` — `donoDoPro`
- `packages/cli/scripts/empacotar.mjs:52` — `__SA_SPONSORS__` no build

## Testes

- `packages/cli/test/cli.test.ts` — "pro (sem internet)"

## Falhas conhecidas

- `data/config.json` está com `pro.ligado: false` e `githubSponsors` vazio: no pacote publicado, `pro instalar` falha sem `SPECIALIST_PRO_REPO`.
