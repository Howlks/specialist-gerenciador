# Dicas do sistema

> Estado: planejado · Área: gerenciador

## O que faz

A janela olha o que está instalado e diz, com o porquê, onde dá para deixar a IA mais leve ou menos confusa: item ligado sem uso, dois itens que fazem a mesma coisa, plugin global que só um projeto usa, item de custo alto e item que não roda neste PC. Cada dica traz uma ação. A ação que muda o computador só roda depois da confirmação na janela. Hoje existe só a dica de 3 ou mais itens sem uso (`gerenciador/tela-instalados.md` R18). Esta spec só vale na janela e só para o Claude Code; o terminal e as outras IAs estão em "Falhas conhecidas".

## Regras

**Cálculo**
R1. `calcularDicas(entrada)` (`packages/core/src/dicas.ts`, novo, sem `node:*`) é função pura: não lê disco, não usa rede nem relógio (a data vem em `entrada.hoje`). Devolve a lista de `{ id, tipo, chaves, porque, economia, acao }`. `tipo` é `nao-roda`, `duplicado`, `sem-uso`, `pesado` ou `escopo`. `id` é `<tipo>:` mais as `chaves` em ordem alfabética, separadas por `|`.
R2. Um item entra em uma dica só. A prioridade é `nao-roda`, `duplicado`, `sem-uso`, `pesado`, `escopo`. Item que já entrou numa dica de prioridade maior sai das outras; um par `duplicado` com um dos dois já usado não entra.
R3. A lista vai da maior `economia` (tokens por conversa) para a menor; no empate, pela prioridade de R2 e depois pelo `id`.
R4. `sem-uso`: entrada ligada que `idleEligible` aceita (`apps/gerenciador/src/interface/src/state/derived.ts:79`), com `usageOf` diferente de `null` e 0 usos em 30 dias, `tokens` de 100 ou mais, histórico lido (`usage[30].files` maior que 0) e sem `installedAt` dentro dos últimos 14 dias. `economia` é o `tokens`. O `porque` traz o último uso, se houver. Ação `desligar`.
R5. `pesado`: entrada ligada com `can.toggle`, `tokens` de 1.000 ou mais, sem estar em `sem-uso`, sem `installedAt` nos últimos 14 dias e com 4 usos ou menos em 30 dias (sem histórico lido, vale só o `tokens`). `economia` é o `tokens`. Ação `desligar`.
R6. `duplicado`: duas entradas ligadas, com `can.toggle` cada uma, em que (a) o item do catálogo de uma lista o da outra em `equivale` (R16), ou (b) as duas têm o mesmo `itemId` com `source` diferente entre `plugin`, `skill` e `mcp`. Dois plugins do mesmo item (`tela-instalados.md` R17) não contam. A dica propõe desligar a de menos usos em 30 dias (sem dado vale 0); no empate, a de mais `tokens`; depois, a de maior `key`. `economia` é o `tokens` da desligada. O `porque` nomeia a outra e o motivo (`equivale` ou `mesmo-item`).
R7. `escopo`: plugin com `scope` `user`, ligado, com 5 ou mais usos em 90 dias, todos numa só pasta de `projects`, quando 3 ou mais pastas tiveram algum evento nesses 90 dias. `economia` é o `tokens`. O `porque` traz o nome da pasta. Ação `copiar-comando`.
R8. `nao-roda`: entrada com `itemId` cujo veredito do PC é `no` (`nucleo/hardware-e-veredito.md` R8, R10 e R13), com o PC lido. `none`, `slow` e `addon` não geram dica. O `porque` é o texto do veredito. Plugin, skill e conector ligados: ação `desligar`. Pasta ou programa com `can.remove`: ação `remover`. `economia` é o `tokens`, ou 0. Entrada desligada não gera dica.

**Dados**
R9. O agente preenche `Entry.tokens` de plugin, skill solta e conector do Claude Code com o `custo` do item que `criarClaude(...).inventario(lerMedidas(<~/.specialist-agent/mcp-medidas.json>))` devolve (`packages/core/src/node/controlador/claude.ts:128`), sem projeto aberto, casando por tipo e nome. Conector sem medida traz `tokensEstimado: true`, e a tela escreve `~`. Sem item casado, `tokens` fica ausente e a entrada não entra em R4 nem em R5. Muda `gerenciador/escanear-instalados.md` R12.
R10. `UsageTotals` ganha `pastas` (quantas pastas de `projects` tiveram evento na janela) e `porPasta` (chave de uso, depois pasta, depois usos). A pasta é o primeiro nível abaixo de `projects`, como o Claude Code a grava. `usageOf` devolve também os usos por pasta, somando as chaves da entrada. Muda `gerenciador/uso.md` R7, R9 e R10.
R11. Cada dica usa a janela de uso do período dela: 30 dias em R4 e R5, 90 em R7 e em `pastas`.

**Tela e ações**
R12. Instalados troca a dica de R18 por uma faixa "Dicas" com as 3 primeiras dicas não dispensadas: o `porque`, a `economia` (`~n tokens`), o botão da ação e "Dispensar", mais "Ver todas (n)". Sem dica, a faixa não aparece. Muda `gerenciador/tela-instalados.md` R18 e `gerenciador/uso.md` R16.
R13. A tela `dicas` (nova no menu, com a contagem) lista todas na ordem de R3, mostra a soma das `economia` (sem contar item duas vezes) e tem "Mostrar dispensadas", que zera `dicasDispensadas`.
R14. `desligar` e `remover` abrem o modal de confirmação com as entradas e o `porque`, e mostram o que acontece (desligar: dá para religar em Instalados; remover: o texto `rm.<source>` de hoje). Só "Confirmar" chama `api.toggle(chave, false)` ou `api.remove(chave)`. Cancelar, fechar e Esc não chamam o agente. Na confirmação, entrada ocupada ou já desligada é pulada. O agente segue `gerenciador/confirmacao-na-janela.md` R1 e R2: sem a chave da janela, nada roda. Fora disso, ação nenhuma muda o computador.
R15. `copiar-comando` copia `claude plugin install <id> --scope project` e mostra o aviso de copiado, sem modal, sem gravar e sem rodar. O `porque` diz para rodar o comando dentro do projeto e remover o plugin global depois, pela gaveta.
R16. `dicasDispensadas` entra em `app-settings.json`: lista de até 200 textos de até 200 caracteres. "Dispensar" acrescenta o `id`; a dica some das duas telas. Dica com o conjunto de `chaves` diferente tem outro `id` e volta. Muda `gerenciador/ajustes.md` R1 e R3.
R17. Depois de uma ação, o scan seguinte (`gerenciador/escanear-instalados.md` R15) recalcula as dicas, e a que foi resolvida some.

**Catálogo**
R18. O item do catálogo ganha `equivale`, lista opcional de ids de outros itens que fazem a mesma coisa. O build recusa lista vazia, id repetido, o próprio id e id fora do catálogo. O campo passa inteiro ao catálogo público. Começa sem valor em todos os itens: sem par curado, só vale o `mesmo-item` de R6. Muda `nucleo/catalogo-formato.md` R4 e `operacao/validacao-do-catalogo.md` R12.

**Limites**
R19. O cálculo roda na janela, sem pedido de rede e sem enviar nada: o uso fica no computador (`gerenciador/uso.md`). Os textos existem em português e inglês, com as mesmas chaves.

## Arquivos

- `packages/core/src/dicas.ts` — novo: `calcularDicas`, os limites (100, 1.000, 4, 14 dias, 5 usos, 3 pastas) e a prioridade (R1 a R8)
- `apps/gerenciador/src/agente/usage.ts:160` — `totals` com `pastas` e `porPasta` (R10); `apps/gerenciador/src/shared/types.ts:222` — `UsageTotals`
- `apps/gerenciador/src/agente/scanner.ts:42` — `tokens` e `tokensEstimado` pelo núcleo (R9); `apps/gerenciador/src/shared/types.ts:39` — `Entry`
- `apps/gerenciador/src/interface/src/state/derived.ts:53` — `usageOf` com `porPasta` e `useDicas` (R4 a R8, R11); `apps/gerenciador/src/interface/src/lib/verdict.ts:12` — veredito de R8
- `apps/gerenciador/src/interface/src/features/installed/InstalledScreen.tsx:123` — faixa (R12); `apps/gerenciador/src/interface/src/features/dicas/DicasScreen.tsx` — novo (R13); `apps/gerenciador/src/interface/src/features/modals/DicaModal.tsx` — novo (R14)
- `apps/gerenciador/src/interface/src/features/shell/views.ts:13` e `apps/gerenciador/src/interface/src/state/store.ts:25` — a view `dicas`
- `apps/gerenciador/src/interface/src/state/actions.ts:150` — ações de R14 a R17; `apps/gerenciador/src/agente/store.ts:10` — `dicasDispensadas` em `AJUSTE_VALIDO`; `apps/gerenciador/src/agente/store.ts:7` — padrão
- `scripts/validar.mjs:134` — `equivale` (R18); `apps/gerenciador/src/interface/src/i18n/pt/screens.ts` e `en/screens.ts` — textos

## Testes

- **Cálculo:** `packages/core/test/dicas.test.ts` (novo) — uma entrada falsa por tipo; limites de R4 e R5 (99 e 100 tokens, 13 e 14 dias, sem histórico); um item só por dica e a prioridade (R2); a ordem de R3; as três escolhas do `duplicado`, e dois plugins do mesmo item fora; `escopo` com 4 e 5 usos, 2 e 3 pastas; veredito `no`, `slow` e `none`; `isomorfico.test.ts` segue passando (R1 a R8).
- **Dados:** `apps/gerenciador/tests/agente/core.test.ts` (muda) — `tokens` igual ao `custo` do núcleo para plugin, skill e conector, `~` no conector sem medida, entrada sem casamento sem `tokens`; `porPasta` e `pastas` com dois projetos falsos (R9, R10).
- **Telas e ações:** `apps/gerenciador/tests/interface/dicas.test.tsx` (novo) — a faixa mostra 3 e "Ver todas"; a tela lista todas e soma sem repetir; desligar e remover só chamam a API depois de "Confirmar"; entrada ocupada é pulada; o comando de `copiar-comando` e nenhuma chamada ao agente; dispensar, voltar com outro conjunto e "Mostrar dispensadas" (R12 a R17).
- **Confirmação no agente:** `apps/gerenciador/tests/agente/confirmacao.test.ts` (muda) — `toggle` e `remove` sem a chave não rodam, também vindos de uma dica; `settings` aceita `dicasDispensadas` válida e ignora a de 201 itens (R14, R16).
- **Catálogo:** `apps/web/test/dados.test.ts` (muda) — `equivale` vazio, repetido, com o próprio id e fora do catálogo; a lista válida chega ao catálogo público (R18).
- **Textos:** `apps/gerenciador/tests/agente/textos.test.ts` (muda) — chaves de `dica.*` nos dois idiomas (R19).

## Falhas conhecidas

- Instalados conta itens sem uso sem ver se há histórico: com 0 arquivos lidos, tudo vira "sem uso". A tela Uso confere (`UsageScreen.tsx:63`), Instalados não. `apps/gerenciador/src/interface/src/features/installed/InstalledScreen.tsx:94`, `apps/gerenciador/src/interface/src/features/installed/InstalledScreen.tsx:123`
- Os tokens de plugin só chegam ao abrir a gaveta ou a lista sem uso da tela Uso, e os de skill são descrição/4 + 20, outra conta que a do núcleo. `apps/gerenciador/src/agente/scanner.ts:95`, `apps/gerenciador/src/interface/src/features/usage/IdleList.tsx:30`, `packages/core/src/controlador/tokens.ts:15`
- Skill solta e conector não têm `installedAt`: R4 e R5 não protegem item recém-instalado desses dois tipos. `apps/gerenciador/src/agente/scanner.ts:82`, `apps/gerenciador/src/agente/scanner.ts:106`
- O uso não guarda a pasta do projeto: ela sai do caminho do `.jsonl`, e o nome é a forma codificada que o Claude Code grava, sem o caminho real. Por isso R15 não leva a pasta no comando. `apps/gerenciador/src/agente/usage.ts:127`
- A mesma chave `plugin:<id>` serve a duas instalações do mesmo plugin em escopos diferentes, e a leitura por arquivo descarta o `projectPath`. suspeita: R7 e a lista de Instalados confundem as duas. `apps/gerenciador/src/agente/scanner.ts:46`, `apps/gerenciador/src/agente/claude.ts:107`
- O veredito do gerenciador é cópia à mão e já diverge do núcleo (sem "Depende do", sem `none` no Mac). `apps/gerenciador/src/interface/src/lib/verdict.ts:15`, `apps/gerenciador/src/interface/src/lib/verdict.ts:19`
- suspeita: `claude plugin install --scope project` é o comando de R15; a opção não foi conferida no código deste repositório. `apps/gerenciador/src/agente/catalog.ts:102`
- O campo `equivale` nasce vazio: a dica `duplicado` por curadoria só aparece depois de a curadoria preencher pares. `data/catalogo.json`
- Fora desta spec: as mesmas dicas no terminal (`specialist-agent contexto`, `nucleo/controlador-medicao-de-custo.md` R16) e no conector MCP; Cursor, Codex e outras IAs (`planejado/gerenciador-em-todas-as-ias.md` R10: sem uso por enquanto).
- Fora desta spec: escopo de skill solta, de conector e de item de projeto; plugin de projeto instalado em 3 ou mais projetos, que pede escopo global; "Desativar todos" por tipo de dica; dicas da comunidade (`planejado/dicas-da-comunidade.md`).
