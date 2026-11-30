# A IA explica o item na conversa

> Estado: planejado · Área: núcleo

## O que faz

O conector MCP devolve, em `get_item` e `install_plan`, o guia do item: como funciona, o que muda no computador e o que a verificação leu e não leu. A IA explica isso em palavras simples antes de pedir para instalar. É o mesmo guia da gaveta (`planejado/guias-e-dicas.md` R3 a R8); aqui ele só chega à conversa. O conector continua sem instalar e sem mudar nada: instalar segue `open_in_app` e a confirmação na janela.

## Regras

**`get_item`**
R1. `get_item` ganha `guia`: `{ comoFunciona, vemJunto, status, efeitos, disco, acesso, leu }`. `status`, `efeitos`, `disco` e `acesso` vêm de `guiaDoItem(m, { os, base, home })`, com o `os` do conector, `base` de `defaultBase()` e `home` de `homedir()`. `vemJunto` são os ids que `resolveDeps` (`packages/core/src/resolve.ts:59`) acrescenta ao item, sem o próprio. `comoFunciona` é `textoDoTipo(catalogo, kind, lang)`: `tiposInfo[kind]` no idioma do conector (`nucleo/conector-mcp.md` R11), com `en.tiposInfo[kind]` em inglês e o texto em português quando falta o inglês; sem texto, `null`.
R2. Catálogo sem `tiposInfo` (guardado ou baixado antes de `planejado/guias-e-dicas.md` R1) deixa `comoFunciona` `null`, sem erro; o resto do guia vale.
R3. `guia.leu` nunca é `null`. Sem `seg`, vale `{ analisado: false }`. Com `seg`, vale o `leu` de guias-e-dicas R8 mais `analisado: true`. O modo compacto apaga campo nulo (`podar`, `packages/cli/src/mcp/tools.ts:125`): por isso a ausência de análise é um objeto, não `null`.
R4. Com `analisado: true`, `guia.naoConfere` traz a lista fixa de guias-e-dicas R9 (injeção em linguagem natural, o que o script de um hook faz além dos padrões, segredo e conteúdo de binário), em frases curtas em inglês, sempre em inglês como `tip` (`nucleo/conector-mcp.md` R11).

**`install_plan`**
R5. Cada item de `items[]` ganha `guia: { efeitos, disco, acesso, leu }`, calculado com `guiaDoItem(m, { os, base, home, plano: it })`, onde `it` é o item do plano já montado. `efeitos` descreve os mesmos `steps` do item, nunca outro cálculo. Item `skip` traz `efeitos` vazio. `leu` segue R3.
R6. O topo de `install_plan` ganha `comoFunciona`, um objeto de `kind` para texto, só com os tipos dos itens que não são `skip` e só os que têm texto, e `naoConfere` (R4) uma única vez, quando algum item tem `leu.analisado` verdadeiro. Os dois somem quando vazios.
R7. `guiaDoItem` aceita `plano` (um `ItemPlan`, `packages/core/src/plan.ts:62`) em `opcoes`: com ele usa `status` e `steps` dele e não chama `itemSteps`; sem ele, chama como hoje. Sem `os`, `guia.ts` não monta `status` nem `efeitos`; `disco`, `acesso` e `leu` vêm das funções puras `discoDe`, `acessoDe` e `leuDe`, que `guiaDoItem` já usa e `guia.ts` passa a exportar. Muda `planejado/guias-e-dicas.md` R3.

**Modo compacto e rede**
R8. `--compacto` mantém `guia` inteiro: `podar` só tira campos vazios, `tip`, `dica` e `securityCheck`. `securityCheck` segue cortado; `guia.leu` é a forma curta dele.
R9. `get_item` e `install_plan` continuam sem rede, sem escrever no disco e sem executar nada (`nucleo/conector-mcp.md` R7). O guia usa só o catálogo carregado.

**O que a IA é mandada a fazer**
R10. A descrição e a `curta` de `get_item` e de `install_plan` mandam a IA, antes de pedir para instalar, explicar com `guia`: o que o item é e como funciona; o que muda no computador, um efeito por vez (pasta, conector, programa, instalador que baixa e roda um script, comando); o que a verificação leu e não leu, dizendo a frase "the code was not read" quando `leu.codigo` é `nao-leu`. A de `open_in_app` passa a dizer "only after explaining the item and the user agreed". Os textos são fixos e em inglês, e nunca trazem "safe", "secure" nem "seguro"; o selo se chama "analisado" (`AGENTS.md`).
R11. A explicação não substitui o aviso de uso avançado: `advancedUse` continua pedindo um sim explícito (`nucleo/conector-mcp.md` R17). O guia não muda `advancedUse`, `security` nem `level`.

**Muda nas outras specs**
`nucleo/conector-mcp.md`: linhas `get_item` e `install_plan` da tabela, R10 (compacto), R11 (idioma de `comoFunciona` e `naoConfere`). `planejado/guias-e-dicas.md` R3 (R7 aqui) e a linha "Fora desta spec" sobre a IA explicar sai. `planejado/conector-hospedado.md` R1: o `get_item` hospedado traz `guia` sem `status` e `efeitos` (dependem do sistema de quem usa), junto de `runsOnThisPC` e `tip` na lista do que difere.

## Arquivos

- `packages/core/src/guia.ts` (novo, de guias-e-dicas) — `plano` opcional, `discoDe`, `acessoDe`, `leuDe` exportados e `textoDoTipo(catalogo, kind, lang)` (R1, R2, R7)
- `packages/core/src/types.ts:111` — `Catalog` ganha `tiposInfo?` e `en?`, hoje lidos por cast (`packages/core/src/filtros.ts:342`)
- `packages/cli/src/mcp/tools.ts:188` — `get_item` com `guia` (R1 a R4); `:219` — `install_plan` com `guia`, `comoFunciona` e `naoConfere` (R5, R6)
- `packages/cli/src/mcp/tools.ts:80`, `:98`, `:104` — descrições e `curta` (R10); `:125` — `podar` (R3, R8)
- `docs/specs/nucleo/conector-mcp.md`, `docs/specs/planejado/guias-e-dicas.md`, `docs/specs/planejado/conector-hospedado.md` — mudam junto

## Testes

- **Guia no `get_item`:** `packages/cli/test/cli.test.ts` ("conector MCP") — item com `skilldir` e item com `claude mcp add`: `guia.efeitos`, `vemJunto` de um item com `deps`, `comoFunciona` em `en` e em `pt`, item sem `seg` com `leu: { analisado: false }`, item com `seg` e `conteudo` nulo com `leu.codigo` `nao-leu` e `naoConfere` (R1 a R4).
- **Guia no `install_plan`:** `packages/cli/test/cli.test.ts` — `pack:jogos-roblox`: `guia.efeitos` de cada item bate com `steps` (mesma contagem, ordem e comando), item `skip` com `efeitos` vazio, `comoFunciona` só com os tipos do plano, `naoConfere` uma vez (R5, R6).
- **Núcleo:** `packages/core/test/guia.test.ts` — com `plano`, `itemSteps` não é chamado e o resultado é igual ao de sem `plano`; sem `os`, sem `status` e `efeitos`; `textoDoTipo` com e sem `tiposInfo` e sem o inglês (R2, R7).
- **Compacto e rede:** `packages/cli/test/controlador.test.ts` — com `compacto: true`, `guia.efeitos`, `guia.leu` (também `{ analisado: false }`) e `comoFunciona` ficam e `securityCheck` não; todos os itens do catálogo passam por `get_item` com `fetch` trocado por um que lança, sem erro e com a casa falsa igual (R3, R8, R9).
- **Textos:** `packages/cli/test/controlador.test.ts` — as descrições de `get_item`, `install_plan` e `open_in_app` citam `guia` ou "explaining"; nem elas nem `naoConfere` têm "safe", "secure" ou "seguro"; `advancedUse` igual ao de antes (R10, R11).

## Falhas conhecidas

- `get_item` devolve `securityCheck` cru, e uma verificação `conteudo` nula parece "não se aplica": a IA não sabe que o código não foi lido. No modo compacto o campo é cortado e a IA fica sem nada sobre segurança. `packages/cli/src/mcp/tools.ts:204`, `packages/cli/src/mcp/tools.ts:130`
- Nenhuma descrição manda a IA explicar o item: `install_plan` só pede os avisos de uso avançado e `open_in_app`, o sim da pessoa. `packages/cli/src/mcp/tools.ts:100`, `:106`
- `install_plan` não passa `has` nem `hasPrereq`: no Linux o guia de item com `brew` sai `manual`, e os pré-requisitos, `found: null`. `packages/cli/src/mcp/tools.ts:222`
- Os `steps` do `install_plan` saem em português ("cria a pasta", "página para baixar") dentro de uma resposta em inglês. `packages/cli/src/install/print.ts:11-12`
- `Catalog` não tem `tiposInfo` nem `en`, e `guia.ts` não existe. Esta spec entra depois de `planejado/guias-e-dicas.md` R1 a R8 e do `recomendar` de `planejado/conselheiro.md` R4. `packages/core/src/types.ts:111`
- O nível efetivo (a revisão vence) já está em `packages/cli/src/mcp/tools.ts:62`; `leuDe` não cria outra cópia, usa a do núcleo que guias-e-dicas consolidar.
- Fora desta spec: guia dos itens de `instalar` do `recomendar` (a IA chama `get_item` com o id), guia de `list_packs` e de `achar_skills` (item já guardado, sem instalação) e a explicação do perfil (`planejado/guias-e-dicas.md` R14 a R17).
- Fora desta spec: a IA dizer "dois itens fazem a mesma coisa" e dicas por tarefa. Donas: `dicas-do-sistema` e `dicas-da-comunidade`.
