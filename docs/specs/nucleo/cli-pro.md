# CLI: pro

> Estado: parcial · Área: núcleo

## O que faz

`specialist-agent pro instalar` baixa packs de um repositório privado e copia agentes e skills para o projeto aberto. O código existe e está desligado: o comando sem argumento diz que o Pro ainda não abriu.

## Regras

R1. O dono do repositório é decidido no build: só existe quando `pro.ligado` é `true` e `apoio.githubSponsors` é uma conta válida em `data/config.json`.
R2. O repositório é `<dono>/specialist-agent-pro`. A variável `SPECIALIST_PRO_REPO` (`dono/repositorio`) substitui.
R3. `pro` sem argumento: mostra "ainda não disponível", o link de apoio e sai com 0.
R4. `pro <outra coisa>`: mensagem de uso e saída 1.
R5. `pro instalar` confere primeiro o repositório e depois o Git. Sem repositório (pacote publicado e sem `SPECIALIST_PRO_REPO`): diz que o Pro ainda não abriu e sai com 1, sem procurar o Git. Sem Git: saída 1.
R6. Clona com `git clone --depth 1 https://github.com/<repo>.git` em `~/.specialist-agent/pro`. Se já existe, `git pull --ff-only`.
R7. Sem acesso ou sem internet com cópia local: usa a cópia e avisa. Sem cópia: explica como receber acesso e sai com 1.
R8. Pack é cada pasta de `packs/` com `agents/` ou `skills/`. Pastas que começam com `.` ficam de fora.
R9. Sem nome e em terminal interativo: lista os packs e pergunta quais. Sem terminal: lista, pede o nome e sai com 1.
R10. Copia para `<pasta atual>/.claude/`. Avisa quando a pasta atual é a pasta pessoal.
R11. Arquivo igual é pulado. Arquivo diferente: pergunta (sim, não, todos, pular todos). Sem terminal, nunca substitui.
R12. `--sim` pula a pergunta "Continuar?", não a de substituir.
R13. `SPECIALIST_PRO_REPO` fora do formato `dono/repositorio` (letras, números, `_`, `.` e `-`) é recusado: `pro instalar` mostra o erro e sai com 1.
R14. `SPECIALIST_PRO_URL` é um link de compra opcional. Só vale com `http` ou `https`; aparece em `pro` e na explicação de acesso (R7).
R15. O subcomando aceita `instalar` e o apelido `install`, sem diferença de maiúscula.
R16. O git roda com `GIT_TERMINAL_PROMPT=0`: nunca pede senha no terminal.
R17. Se `~/.specialist-agent/pro` existe sem `.git`, o comando manda apagar a pasta e sai com 1.
R18. A descrição do pack vem de `pack.json` (`descricao` ou `description`) ou, sem ela, da primeira linha não vazia do `README.md`, sem os `#`.
R19. Nenhum pack no repositório: saída 1.
R20. Nome de pack é comparado sem diferença de maiúscula nem acento. Nome desconhecido lista os disponíveis e sai com 1.
R21. A resposta aceita números separados por vírgula, espaço ou `;`, ou `todos`, `all` ou `t`. Resposta vazia diz "Nada foi instalado" e sai com 0. Número inválido sai com 1.
R22. Só arquivos comuns são copiados: atalhos (symlinks) dentro do pack ficam de fora.
R23. Dois packs com o mesmo arquivo: o plano marca o segundo como conflito, e a cópia trata o que o primeiro gravou como arquivo diferente (R11).
R24. "Continuar?" tem não como padrão. Cancelar diz "Nada foi copiado" e sai com 0.
R25. Falha ao copiar um arquivo: mostra o erro, segue com os outros e sai com 1.

## Arquivos

- `packages/cli/src/commands/pro.ts:142` — `runPro`; `:94` — `proInstall`; `:41` — `choosePacks`
- `packages/cli/src/pro/repo.ts:25` — `proRepo`; `:32` — `buyUrl`; `:46` — `syncProRepo`
- `packages/cli/src/pro/repo.ts:88` — `listPacks`; `:128` — `planPackCopy`; `:161` — `copyPackFiles`
- `packages/cli/src/pro/dono.ts:10` — `donoDoPro`
- `packages/cli/scripts/empacotar.mjs:52` — `__SA_SPONSORS__` no build

## Testes

- `packages/cli/test/cli.test.ts` — "pro (sem internet)": R1, R2, R13, R14, R8, R22, R11, R23 e "todos"
- `packages/cli/test/cli.test.ts:188` — `pro` e `pro xpto` (R3, R4)

## Falhas conhecidas

- `data/config.json` está com `pro.ligado: false` e `githubSponsors` vazio: no pacote publicado, `pro instalar` falha sem `SPECIALIST_PRO_REPO` (`packages/cli/src/pro/repo.ts:27`).
