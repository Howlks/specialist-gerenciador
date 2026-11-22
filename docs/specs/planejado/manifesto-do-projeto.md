# Manifesto do projeto

> Estado: planejado · Área: núcleo

## O que faz

O `specialist.json`, no repositório, lista as skills, os plugins e os conectores do catálogo que o projeto usa. `specialist-agent projeto` mostra a diferença com o Claude Code e instala o que falta, com confirmação. Só o catálogo e a instalação entram aqui: perfis, biblioteca e outras IAs não são desta spec.

## Regras

R1. `specialist.json`, na pasta atual, é `{ "versao": 1, "itens": [...] }`. Cada item é o id de um item do catálogo de `kind` `skill`, `plugin`, `mod` ou `mcp`. Item instalado por `repo`, `skilldir` ou por um `claude plugin install` em `i.c` vai como `<id>@<commit>`, com o commit inteiro: 40 hex minúsculos, como `seguranca-fase-2.md` R1. Os outros vão como `<id>`, sem `@`, e só a presença é conferida.
R2. `projeto` compara o manifesto com o que o escaneamento do gerenciador acha no Claude Code (`escanear-instalados.md`) e mostra três listas. **Falta**: nenhuma coisa instalada tem `itemId` igual ao id. **Sobra**: coisa instalada ligada a um item de `kind` `skill`, `plugin`, `mod` ou `mcp` que o manifesto não lista. **Outro commit**: o commit instalado difere do `<commit>` do manifesto; o terminal só mostra, porque não atualiza item (`cli-comandos.md` R10). Coisa instalada sem ligação ao catálogo não entra em lista: o terminal diz quantas são e não mexe nelas.
R3. `projeto --conferir` confere só o arquivo, sem ler a máquina: não instala, não grava, não pergunta e não precisa do Claude Code. Sai com 1 e lista cada problema quando o manifesto é inválido (R6), um item tem selo efetivo `risco` (R4) ou o commit de um item difere do analisado (R7). Sem problema, sai com 0.
R4. Item do manifesto com selo efetivo `risco` (R18 de `catalogo-formato.md`) nunca entra no plano, nem com `--avancado`: `projeto` sai com 1, diz o motivo e não instala nada. Item de uso avançado (`isAdvancedItem`, `packages/core/src/catalog.ts`) sem risco pede o mesmo aceite de `instalar`: o aviso sai antes da pergunta, e `--sim` sem `--avancado` sai com 1 sem instalar nada, como `cli-instalar.md` R7.
R5. `projeto` (apelido `project`) aceita `--sim`, `--simular`, `--avancado`, `--atualizar` (como `cli-comandos.md` R17), `--conferir` e `--gravar` (R8). Para a lista **falta**, usa o plano de `instalar <ids>` (`cli-instalar.md` R7 a R10). Com o agente ligado e sem `--sim`, manda os ids ao gerenciador (`pedirAoAgente`, `packages/cli/src/agente/abrir.ts`): a janela mostra o plano e a pessoa confirma lá, e o terminal sai com 0 sem instalar. Sem agente, imprime o plano e pergunta `[s/N]`; `--sim` não pergunta; `--simular` só imprime e sai com 0. Resposta diferente de sim sai com 0 e deixa o disco igual. Com a lista **falta** vazia, não imprime plano nem pergunta. Nada muda sem a pessoa confirmar.
R6. Manifesto inválido não muda nada: sai com 1 e lista todos os problemas de uma vez. É inválido quando: o arquivo falta ou não é JSON; `versao` não é 1 (também quando é maior); `itens` não é lista; um item não é texto; o id está fora de `^[a-z0-9][a-z0-9._-]{0,63}$`, se repete, não está no catálogo carregado (a mensagem sugere `--atualizar`) ou é de outro `kind`; item que pede commit (R1) vem sem ele ou com commit fora de `^[0-9a-f]{40}$`; item que não pede commit vem com `@`. Chave de topo desconhecida é ignorada.
R7. Item de **falta** com `<id>@<commit>` e `seg.commit` (`packages/core/src/catalog.ts`) cujo começo não é o do commit do manifesto: o plano mostra `manifesto pede <7 hex>, analisado <7 hex>` e instala só o analisado, nunca o do manifesto. Sem `seg.commit`, mostra `sem commit analisado` e segue o plano de `instalar`; no `--conferir` isso é só aviso. Quem leva a pasta já instalada ao analisado é `seguranca-fase-2.md` R3.
R8. `projeto --gravar` monta `itens` com as coisas instaladas ligadas a um item de `kind` `skill`, `plugin`, `mod` ou `mcp`, em ordem de id, com o commit instalado onde R1 pede, e mostra o arquivo. Pergunta `[s/N]` e grava; `--sim` grava sem perguntar; `--simular` só mostra. Item cujo commit instalado não se lê fica de fora e é listado. Arquivo que existe mantém as chaves que esta spec não conhece; arquivo que não é JSON não é regravado.

## Arquivos

- novos: `packages/core/src/setup-do-projeto.ts` (tipo, formato e validação, R1 e R6) e `packages/cli/src/commands/projeto.ts` (R2 a R5, R7, R8)
- `packages/cli/src/args.ts` — comando novo e as opções `conferir` e `gravar`; `packages/cli/src/run.ts` — distribuição; `packages/cli/src/help.ts` — a ajuda ganha `projeto`
- `apps/gerenciador/src/agente/scanner.ts` — o escaneamento que o comando reaproveita (R2); `apps/gerenciador/src/agente/files.ts` — `readGitInfo`, o commit da pasta do item

## Testes

- `packages/core/test/setup-do-projeto.test.ts` — novo; aceite de R1 e R6: manifesto válido lido item a item (`<id>` e `<id>@<commit>`); um caso por problema de R6 (`versao` 2, `itens` que não é lista, item que não é texto, id fora do padrão, repetido, fora do catálogo com a dica de `--atualizar`, de `kind` `app`, `skilldir` sem commit, commit com 39 hex ou com maiúscula, `@` num item `info`) e todos juntos numa lista só.
- `packages/cli/test/projeto.test.ts` — novo; aceite de R2 a R5, R7 e R8, com `executePlan` e `pedirAoAgente` falsos, como `packages/cli/test/avancado.test.ts`: as três listas; com agente, só `pedirAoAgente` roda; sem agente, "não" e `--simular` deixam o disco igual e `--sim` chama `executePlan` só com os itens em falta; sem nada em falta, sai com 0 sem perguntar; item `risco` sai com 1 mesmo com `--avancado`; avançado com `--sim` sem `--avancado` sai com 1; `--conferir` dá os problemas de R3; commit do manifesto diferente do `seg.commit` instala o analisado (R7); `--gravar` mostra, pergunta e recusa arquivo ilegível (R8).

## Falhas conhecidas

- O plano instala o HEAD (`packages/core/src/plan.ts`) e `seg.commit` guarda 12 hex (`seguranca-do-catalogo.md` R13): nada instala nem confere o commit do manifesto antes de `seguranca-fase-2.md` R1 a R3.
- O núcleo não lê o commit instalado: só o agente lê o `gitCommitSha` (`apps/gerenciador/src/agente/claude.ts`) e o `.git` das pastas (`apps/gerenciador/src/agente/files.ts`).
- Quase todo comando do catálogo instala no Claude Code (`packages/core/src/plan.ts`): por isso R2 compara só com ele. Item que só se liga ao catálogo pelo id, como `emil` (instala a skill `emil-design-eng`), cairia em **falta** mesmo instalado.
