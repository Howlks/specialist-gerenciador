# Tela Instalados

> Estado: pronto · Área: gerenciador

## O que faz

É a tela inicial. Lista tudo o que o scan achou, com versão, situação e uso. Daqui a pessoa liga, desliga, atualiza, abre a pasta e chega aos detalhes.

## Regras

R1. O topo mostra o total, quantos têm atualização e quantos estão desligados.
R2. "Verificar" pede a verificação completa e mostra o progresso. O `title` do botão traz a hora da última verificação. Se a verificação falha, o botão volta ao normal e aparece o aviso `err.check`.
R3. Avisos no topo: sem o comando `claude` (com o botão de instalar o `claude-code`, se o catálogo tem); itens instalados com selo `risco`, com o nome de todos eles e o botão que abre o primeiro.
R4. Antes da primeira leitura, mostra os avisos e "procurando" com a animação. Sem nada instalado, mostra os avisos, "Escolhidos no site", o vazio com o botão para Packs e as sugestões.
R5. "Escolhidos no site" aparece com conta ligada e itens do Meu setup que faltam aqui (veja `conta-google.md`). Cada item tem "Instalar" e "Dispensar", e a linha abre a gaveta do item do catálogo. "Instalar todos" só aparece com mais de 1 item.
R6. Busca pelo nome traduzido, nome, id e descrição, sem diferenciar maiúsculas.
R7. Filtro de situação: todos, com atualização, desligados, descontinuados, parados. Cada chip mostra a contagem. Só aparecem os que têm pelo menos 1.
R8. Filtro de tipo: todos, plugin, mod, skill, MCP, app. Tudo o que não é plugin, mod, skill ou MCP conta como app. Cada chip mostra a contagem. Só aparecem os tipos com pelo menos 1.
R9. Os filtros desta tela ficam só na memória; não vão para a URL.
R10. Ordem: pior situação primeiro (descontinuado, atualizar, parado, atualizado, desconhecido); depois, nome.
R11. Colunas: chave de ligar (só para quem aceita), nome com origem, tipo, versão, situação, usos e ações.
R12. A versão mostra `v<versão>`, `latest`, os 7 primeiros caracteres do commit ou `—`.
R13. Os usos seguem o período escolhido na tela Uso e mostram o número ou `0`. Mostram `—` quando o uso ainda não carregou, quando o item é mod ou plugin sem inventário, e quando a origem não é plugin, skill nem MCP.
R14. Ações da linha: atualizar (se há atualização e `can.update`), abrir a pasta (se há pasta) e detalhes. A linha inteira abre a gaveta.
R15. Um item ocupado (tarefa na fila ou clique recente) mostra o indicador e não aceita outro ligar/desligar. O clique sai do estado ocupado quando chega um evento de tarefa com aquele item, ou na hora, se a chamada volta sem tarefa (403 `confirmar` ou `null`).
R16. Item com selo `risco` leva a marca na linha. Item desligado leva "desligado".
R17. Item de catálogo com vários plugins mostra `<nome> · <plugin>`.
R18. Dica no rodapé com 3 ou mais itens sem uso em 30 dias.
R19. "Combina com o que você tem": até 2 packs quase completos (menos itens faltando primeiro), cada um pelo primeiro item faltante; depois itens das mesmas categorias, não arquivados e que rodam no PC, até somar 4. Com menos de 3 sugestões, completa até 4 com populares fixos, sem olhar se rodam no PC nem se estão arquivados.
R20. Não há seleção em massa na tabela.
R21. "Atualizar tudo (n)" aparece com 1 ou mais itens na situação `atualizar` e `n` conta todos eles. O clique manda para a fila só os que têm `can.update`, sem modal, e abre a Fila quando a tarefa é criada. "Atualizar" de um item só mostra "Na fila" quando a tarefa é criada. Sem tarefa (403 `confirmar` ou nenhum passo), a tela fica onde estava.
R22. Se nada sobra depois da busca e dos filtros, a tabela mostra a linha `f.none`.
R23. Se a chamada ao agente falha (agente fora ou erro) em atualizar, atualizar tudo, ligar/desligar, remover, marcar como feito, confirmar a instalação, cancelar, responder ou limpar a fila, a janela mostra o aviso `err.action`, sem rejeição solta: a tela fica onde estava, o modal de remover segue aberto e o item não fica ocupado.

## Arquivos

- `apps/gerenciador/src/interface/src/features/installed/InstalledScreen.tsx:14` — topo, avisos e corpo
- `apps/gerenciador/src/interface/src/features/installed/EntryTable.tsx:18` — busca, filtros e ordem
- `apps/gerenciador/src/interface/src/features/installed/EntryRow.tsx:20` — a linha
- `apps/gerenciador/src/interface/src/features/installed/suggestion-rules.ts:13` — sugestões
- `apps/gerenciador/src/interface/src/features/installed/ChosenOnSite.tsx:8` — escolhidos no site
- `apps/gerenciador/src/interface/src/state/derived.ts:10` — situação, contagens, nome, versão e uso
- `apps/gerenciador/src/interface/src/state/actions.ts:157` — verificar; `:166` — atualizar; `:171` — atualizar tudo; `:178` — ligar/desligar
- `apps/gerenciador/src/interface/src/state/events.ts:13` — evento de tarefa que tira o item de ocupado
- `apps/gerenciador/src/agente/rpc.ts:143` — `update`; `:157` — `toggle` no agente

## Testes

- `apps/gerenciador/tests/interface/app.test.tsx` — lista com situação e "Atualizar tudo"; ligar e desligar com o item ocupado; estado de procura; a linha abre a gaveta.
- `apps/gerenciador/tests/interface/janela.test.tsx:83` — chamada sem tarefa: nada de "Na fila", a tela fica e o item não fica ocupado (R15, R21).
- `apps/gerenciador/tests/interface/telas-instalados-descobrir.test.tsx` — falha do agente nas ações vira aviso, sem item ocupado (R23).
- As sugestões, os filtros da tabela e "Escolhidos no site" nesta tela não têm teste.

## Falhas conhecidas

- "Atualizar tudo (n)" conta itens sem `can.update`, que o clique não envia. `apps/gerenciador/src/interface/src/state/derived.ts:29`, `apps/gerenciador/src/interface/src/state/actions.ts:174`
- A lista de populares é fixa no código. `apps/gerenciador/src/interface/src/features/installed/suggestion-rules.ts:11`
- Os populares não passam pelo filtro de "roda no PC" nem pelo de arquivados. `apps/gerenciador/src/interface/src/features/installed/suggestion-rules.ts:31`
- As sugestões só olham categoria e estrelas. Não usam uso real, perfil de tarefa nem custo de contexto. `apps/gerenciador/src/interface/src/features/installed/suggestion-rules.ts:23`
