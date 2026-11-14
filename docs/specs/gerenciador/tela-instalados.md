# Tela Instalados

> Estado: pronto · Área: gerenciador

## O que faz

É a tela inicial. Lista tudo o que o scan achou, com versão, situação e uso. Daqui a pessoa liga, desliga, atualiza, abre a pasta e chega aos detalhes.

## Regras

R1. O topo mostra o total, quantos têm atualização e quantos estão desligados.
R2. "Verificar" pede a verificação completa e mostra o progresso. "Atualizar tudo (n)" aparece com 1 ou mais atualizações e manda todos os atualizáveis para a fila, sem modal.
R3. Avisos no topo: sem o comando `claude` (com o botão de instalar o `claude-code`, se o catálogo tem); itens instalados com selo `risco`, com o botão que abre o primeiro.
R4. Antes da primeira leitura, mostra "procurando" com a animação. Sem nada instalado, mostra o vazio com o botão para Packs.
R5. "Escolhidos no site" aparece com conta ligada e itens do Meu setup que faltam aqui (veja `conta-google.md`).
R6. Busca por nome, id e descrição, sem diferenciar maiúsculas.
R7. Filtro de situação: todos, com atualização, desligados, descontinuados, parados. Só aparecem os que têm pelo menos 1.
R8. Filtro de tipo: todos, plugin, mod, skill, MCP, app. Tudo o que não é plugin, mod, skill ou MCP conta como app. Só aparecem os tipos com pelo menos 1.
R9. Os filtros desta tela ficam só na memória; não vão para a URL.
R10. Ordem: pior situação primeiro (descontinuado, atualizar, parado, atualizado, desconhecido); depois, nome.
R11. Colunas: chave de ligar (só para quem aceita), nome com origem, tipo, versão, situação, usos e ações.
R12. A versão mostra `v<versão>`, `latest`, os 7 primeiros caracteres do commit ou `—`.
R13. Os usos seguem o período escolhido na tela Uso. `—` quer dizer que o tipo não tem uso medido.
R14. Ações da linha: atualizar (se há atualização), abrir a pasta e detalhes. A linha inteira abre a gaveta.
R15. Um item ocupado (tarefa na fila ou clique recente) mostra o indicador e não aceita outro ligar/desligar.
R16. Item com selo `risco` leva a marca na linha. Item desligado leva "desligado".
R17. Item de catálogo com vários plugins mostra `<nome> · <plugin>`.
R18. Dica no rodapé com 3 ou mais itens sem uso em 30 dias.
R19. "Combina com o que você tem": até 2 packs quase completos (menos itens faltando primeiro); depois itens das mesmas categorias, não arquivados e que rodam no PC, até somar 4; com menos de 3 sugestões, completa com populares fixos.
R20. Não há seleção em massa na tabela.

## Arquivos

- `apps/gerenciador/src/interface/src/features/installed/InstalledScreen.tsx:14` — topo, avisos e corpo
- `apps/gerenciador/src/interface/src/features/installed/EntryTable.tsx:18` — busca, filtros e ordem
- `apps/gerenciador/src/interface/src/features/installed/EntryRow.tsx:20` — a linha
- `apps/gerenciador/src/interface/src/features/installed/suggestion-rules.ts:13` — sugestões
- `apps/gerenciador/src/interface/src/features/installed/ChosenOnSite.tsx:8` — escolhidos no site
- `apps/gerenciador/src/interface/src/state/derived.ts:10` — situação, contagens, nome e versão
- `apps/gerenciador/src/interface/src/state/actions.ts:107` — atualizar, atualizar tudo e ligar/desligar

## Testes

- `apps/gerenciador/tests/interface/app.test.tsx` — lista com situação e "Atualizar tudo"; ligar e desligar com o item ocupado; estado de procura; a linha abre a gaveta.
- As sugestões e os filtros da tabela não têm teste.

## Falhas conhecidas

- As ações não tratam erro: uma chamada que falha vira rejeição solta e o aviso "Na fila" pode aparecer sem tarefa. `apps/gerenciador/src/interface/src/state/actions.ts:107`
- "Atualizar tudo" sem nada atualizável ainda navega para a Fila. `apps/gerenciador/src/interface/src/state/actions.ts:112`
- A lista de populares é fixa no código. `apps/gerenciador/src/interface/src/features/installed/suggestion-rules.ts:11`
- As sugestões só olham categoria e estrelas. Não usam uso real, perfil de tarefa nem custo de contexto.
