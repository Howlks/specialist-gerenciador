# Política de equipe: lista permitida, item obrigatório e auditoria

> Estado: planejado · Área: núcleo

## O que faz

Um arquivo de política, no repositório do projeto ou na máquina, diz quais itens do catálogo e quais donos são permitidos, proibidos ou obrigatórios. O terminal, o conector MCP e o gerenciador recusam o que a política proíbe e dizem por quê. O obrigatório que falta aparece no relatório de `specialist-agent politica`, sem instalar sozinho. É regra de equipe, não barreira: quem edita o arquivo muda a política, e ela só aperta o que já vale. Esta é a primeira fatia. O registro de quem instalou o quê e o export dele ficam para outra spec, depois de `gerenciador/registro.md` (veja "Falhas conhecidas").

## Regras

**O arquivo**
R1. Dois arquivos valem juntos. O do projeto é `specialist-politica.json`: o terminal e o conector o procuram na pasta de trabalho e nas de cima, valendo o primeiro achado; a busca para na pasta que tem `.git` (ela entra) e nunca olha a pasta do usuário. O da máquina é `~/.specialist-agent/politica.json`. O agente lê só o da máquina, e `SA_HOME` troca a pasta dele (`gerenciador/arquivos-no-disco.md` R10). Os arquivos são lidos a cada uso, sem cache. Arquivo ausente é "sem política", não erro.
R2. Formato: `{ "versao": 1, "permitidos": { "itens": [], "donos": [] }, "proibidos": { "itens": [], "donos": [] }, "obrigatorios": [] }`. `itens` e `obrigatorios` são ids do catálogo; `donos` são o começo de `repo` (`dono/nome`), sem diferença de maiúsculas. Só `versao` é obrigatória. `permitidos` ausente não restringe; com as duas listas vazias, não permite nada.
R3. Política inválida lista todos os problemas de uma vez: não é JSON ou o topo não é objeto; `versao` diferente de 1, a maior inclusive; chave desconhecida em qualquer nível (não há campo para dispensar aviso ou confirmação); lista que não é de textos; id fora de `^[a-z0-9][a-z0-9._-]{0,63}$`; dono fora de `^[a-z0-9][a-z0-9-]{0,38}$`; texto repetido na mesma lista; obrigatório fora do catálogo carregado (a mensagem sugere `--atualizar`) ou de `kind` diferente de `skill`, `plugin`, `mod` e `mcp`; obrigatório que algum dos dois arquivos recusa (R6). Id de `itens` fora do catálogo vale, com aviso.
R4. Política inválida, ou arquivo que existe e não se lê, não é ignorada: nada que instala, atualiza ou liga item do catálogo roda (R8 a R11), e a resposta traz o caminho e os problemas. Só `specialist-agent politica` (R13) continua, para mostrar o erro.
R5. A política só aperta. Item em `permitidos` ou em `obrigatorios` mantém o aviso e o aceite de uso avançado (`nucleo/cli-instalar.md` R8, `gerenciador/plano-e-uso-avancado.md` R15), a confirmação na janela (`gerenciador/confirmacao-na-janela.md` R1) e, depois de `seguranca-fase-2.md` R13, o plano sem passos do item `bloqueado`.

**Avaliar**
R6. Cada arquivo avalia sozinho, e o item é recusado se qualquer um o recusa: `proibido-item` (id em `proibidos.itens`), `proibido-dono` (dono em `proibidos.donos`) ou `fora-da-lista` (há `permitidos` e o item não está em `itens` nem tem dono em `donos`). Proibido vence permitido. O primeiro arquivo que recusa, o do projeto antes do da máquina, é o que aparece na recusa.
R7. `buildPlan` ganha a opção `politica`; sem ela, nada muda. Com ela, o plano traz `recusados` (`id`, `motivo`, `arquivo` e `por`, o item que puxou quando é dependência), e o recusado sai de `items` e não gera passo. Dependência e pack entram na conta: pedido com item recusado no plano não instala nada, nem os outros itens. Muda `nucleo/plano-de-instalacao.md` R1.

**Onde obedece**
R8. Terminal: `instalar`, e o plano de `projeto` (`planejado/mais-ias-e-manifesto.md` R19), com recusado não imprime o plano. Imprime "Recusados pela política" (id, motivo em palavras, arquivo e `por`) e "Nada foi instalado.", e sai com 1, também com `--simular` e `--sim`, sem perguntar. Alvo desconhecido dá o erro de `nucleo/cli-instalar.md` R2 antes. Muda R7 e R9 de lá.
R9. Conector: `install_plan` com recusado devolve `refused` (`id`, `reason`, `file`, `via`) e `items` vazio; `open_in_app` devolve `sent: false` e `refused`, e não manda nada ao agente. Política inválida devolve `error` com os problemas e `sent: false`. Muda `nucleo/conector-mcp.md` R7 e R8.
R10. Agente: `plan` (só lê) devolve também `recusados`. `install` com a chave e recusado não cria tarefa nem pedido pendente: responde 403 `{ ok: false, erro: 'politica', recusados }`, sem entrar no log como "chamada falhou". Sem a chave, segue `gerenciador/confirmacao-na-janela.md` R3 e a janela mostra os recusados no plano.
R11. Agente: `update`, `rollback` e `toggle` para ligar, de item do catálogo que a política recusa, respondem 403 `politica` sem tarefa. `toggle` para desligar e `remove` de obrigatório também, com motivo `obrigatorio`. Seguem como hoje: desligar e remover proibido, atualizar e voltar versão de obrigatório. Coisa instalada sem `itemId` não é avaliada. A conferência da chave vem antes, e `gerenciador/confirmacao-na-janela.md` R9 continua valendo.
R12. Janela: o plano lista cada recusado com motivo, arquivo e `por`, e o botão "Instalar" fica desligado enquanto houver um. O 403 `politica` de `update`, `toggle`, `remove` e `rollback` mostra a mesma lista num aviso, sem "Na fila". Muda `gerenciador/plano-e-uso-avancado.md` R4 e R10.

**Conferir**
R13. `specialist-agent politica` (apelido `policy`), sem opção: sem arquivo, diz "Sem política." e sai com 0. Com arquivo, mostra cada um (caminho e sha256 do texto lido) e as listas, e sai com 1 se a política é inválida (R3). Não grava, não faz pedido de rede e não pergunta. Muda `nucleo/cli-comandos.md` R1.
R14. Com política válida, compara com o inventário e imprime três listas. **Falta**: obrigatório sem item de `catalogo` igual no Claude Code e sem a pasta, pela conta de `falta` de `planejado/mais-ias-e-manifesto.md` R8; o `bloqueado` (`seguranca-fase-2.md` R13) sai com essa marca. **Desligado**: o obrigatório que existe e está desligado ou na biblioteca. **Proibido instalado**: item de `catalogo` recusado em qualquer IA presente. Sai com 1 se alguma lista tem item. Item sem `catalogo` não é avaliado; só a contagem "fora do catálogo: n" sai.
R15. Com **Falta** não vazia, termina com `specialist-agent instalar <ids>`, sem o `bloqueado`. O comando nunca instala, liga, desliga nem remove: nada muda sem a pessoa confirmar no plano de sempre.

## Arquivos

- Construção em dois PRs: PR1 no núcleo e no terminal (R1 a R9, R13 a R15); PR2 no agente e na janela (R10 a R12).
- `packages/core/src/politica.ts` (novo) — formato, validação e avaliação (R2, R3, R6); puro, como `plan.ts`, que também roda no navegador
- `packages/core/src/node/politica.ts` (novo) — acha e lê os arquivos (R1, R4)
- `packages/core/src/plan.ts:163` — `PlanOptions.politica`; `:201` — `buildPlan` e `recusados` (R7); `:138` — `PlannedItem`
- `packages/cli/src/commands/instalar.ts:68` — chama `buildPlan` com a política; `:85` — a recusa antes de imprimir o plano (R8)
- `packages/cli/src/commands/politica.ts` (novo) — o comando (R13 a R15); `packages/cli/src/args.ts:9` e `:11` — comando e apelido; `packages/cli/src/run.ts:55` — distribuição
- `packages/cli/src/mcp/tools.ts:239` — `install_plan`; `:264` — `open_in_app` (R9)
- `apps/gerenciador/src/agente/ops.ts:55` — `installPlan` passa a política (R7, R10); `apps/gerenciador/src/agente/rpc.ts:110` — a checagem ao lado de `naJanela`; `:121-165` — `plan`, `install`, `update`, `toggle`, `remove` e `rollback` (R10, R11)
- `apps/gerenciador/src/agente/servidor.ts:297` — o 403 `politica` ao lado do `confirmar`; `apps/gerenciador/src/shared/types.ts:185` — `Plan` ganha `recusados`
- `apps/gerenciador/src/interface/src/features/plan/PlanModal.tsx:27` — recusados e botão; `apps/gerenciador/src/interface/src/api/http.ts:100` — o 403 `politica` (R12)
- Specs que mudam junto: `nucleo/cli-comandos.md` R1, `nucleo/cli-instalar.md` R7 e R9, `nucleo/conector-mcp.md` R7 e R8, `nucleo/plano-de-instalacao.md` R1, `gerenciador/plano-e-uso-avancado.md` R4 e R10, `gerenciador/confirmacao-na-janela.md`, `gerenciador/arquivos-no-disco.md` R1, `planejado/conselheiro.md` R4 e R5 (`instalar` sem recusado)

## Testes

- **Arquivo e avaliação:** `packages/core/test/politica.test.ts` (novo) — R2 a R7: um caso por problema de R3 e todos juntos numa lista só; `proibido-item`, `proibido-dono` com maiúsculas, `fora-da-lista`, proibido vence permitido; dois arquivos, com conflito de obrigatório; dependência recusada leva o pedido inteiro; `buildPlan` sem `politica` igual ao de hoje.
- **Achar o arquivo:** `packages/core/test/politica-arquivo.test.ts` (novo), na casa de `packages/core/test/casa-falsa.ts` — R1 e R4: pasta de cima, parada no `.git`, sem olhar a pasta do usuário, ausente, ilegível, e sem cache entre duas leituras.
- **Terminal e conector:** `packages/cli/test/politica.test.ts` (novo), com `executePlan` falso como `packages/cli/test/avancado.test.ts` — R8 e R9: sai com 1 e não executa, com `--sim` e `--simular`; política inválida; `open_in_app` não chama `pedir`.
- **Agente e janela:** `apps/gerenciador/tests/agente/confirmacao.test.ts` — R10 e R11: com a chave, 403 `politica` sem tarefa nem pedido; sem a chave, pedido pendente; `remove` de obrigatório recusado. `apps/gerenciador/tests/interface/pedidos.test.tsx` — R12: recusados no plano e botão desligado.
- **Conferir:** `packages/cli/test/politica.test.ts` (novo) — R13 a R15 na casa falsa: as três listas, `fotografar` igual antes e depois, saída 0 e 1, "fora do catálogo: n".

## Falhas conhecidas

- Nada filtra o catálogo: `buildPlan` monta plano para qualquer id (`packages/core/src/plan.ts:201`), o agente instala com a chave (`apps/gerenciador/src/agente/rpc.ts:142`) e `open_in_app` manda qualquer id (`packages/cli/src/mcp/tools.ts:264`).
- O controlador não lê política: `planoPerfil` (`packages/core/src/node/controlador/controlador.ts:202`) e `devolver` (`:337`) ligam item proibido, e `guardar` (`:312`) e o perfil guardam obrigatório. Os `fixos` são textos crus (`nucleo/controlador-perfis.md`, Falhas conhecidas).
- O agente só recebe ids: `/api/pedido` não leva a pasta do projeto (`apps/gerenciador/src/agente/servidor.ts:315`), então a política do projeto não vale na janela.
- O dono vem de `repo`, mas sete itens instalam de outro repositório (`seguranca-fase-2.md`, Falhas conhecidas) e `repo` e `skilldir` clonam `i.url` (`packages/core/src/plan.ts:118`, `:128`): `donos` pode não ser o da origem real.
- Não há histórico durável do que foi instalado: as tarefas ficam na memória (`gerenciador/registro.md`, Falhas conhecidas) e `agente remover --tudo` apaga `~/.specialist-agent` (`packages/cli/src/agente/instalacao.ts:583`).
- Fora desta spec: a política do projeto na janela. O agente lê só a da máquina (R1); levar a pasta do projeto no `/api/pedido` (`abrir` e `open_in_app`) para o agente ler o arquivo de lá exige um pedido que carrega caminho de fora, e fica para spec própria, ainda não escrita, depois de `planejado/tela-de-perfis.md`, dona do `/api/pedido` de perfil.
- Fora desta spec: o controlador de contexto obedecer a política (proibido não liga nem volta da biblioteca; obrigatório não é guardado nem entra em `guardar --todos`). Spec própria, ainda não escrita, sobre `nucleo/controlador-perfis.md`; até lá `perfil fixar <ids>` cobre o obrigatório.
- Fora desta spec: a auditoria (quem instalou o quê), em spec própria depois de `gerenciador/registro.md`, que passa a trazer a origem do pedido na linha `tarefa`. Já decidido: arquivo `auditoria.jsonl` separado, que só acrescenta e nunca gira; o "quem" é o usuário do sistema, gravado só no computador e só com o registro ligado em Ajustes, desligado de início; o `instalar` do terminal grava direto, com a origem que `gerenciador/registro.md` definir; juntar os registros é por export (`auditoria --formato json|csv`, que só imprime) que cada pessoa entrega, sem servidor nem Drive.
- Fora desta spec: o dono real da origem do item (R2 usa o começo de `repo`). Trocar para o dono de `i.url` nos itens `repo` e `skilldir` depende de `planejado/seguranca-fase-2.md` fixar de onde cada item é instalado.
