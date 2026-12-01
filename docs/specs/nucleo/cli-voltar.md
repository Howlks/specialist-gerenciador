# CLI: voltar

> Estado: pronto · Área: núcleo

## O que faz

`specialist-agent voltar <id ou chave>` (apelido `rollback`) mostra para qual versão um item volta e abre o gerenciador na confirmação. O terminal não muda nada: a volta só roda depois do clique na janela.
Como cada tipo volta está em `docs/specs/gerenciador/voltar-ignorar-novidades.md`.

## Regras

R1. Aceita exatamente um argumento. Outro número de argumentos é erro de uso, com a mensagem `voltar <id do catálogo ou chave>` e saída 1.
R2. Exige o agente ligado. Desligado: mensagem `agente iniciar` e saída 1.
R3. Lê o estado do agente pela chamada `boot`, com o código secreto de `agente.json` no cabeçalho `Authorization: Bearer`. É a única chamada que o terminal faz.
R4. Procura primeiro pela chave exata da entrada; depois pelo id do catálogo, em minúsculas (a primeira entrada dele que está em `previous`).
R5. Sem a entrada em `previous`: avisa "Não há versão anterior guardada" e sai com 1. `previous` traz só itens com versão guardada e com jeito de voltar (`comoVolta` não nulo); antes do primeiro escaneamento, vem vazio.
R6. A versão é guardada pelo agente antes de cada atualização pedida ao gerenciador, só quando há commit, versão ou pacotes do pip válidos. Ficam até 5 por item; `previous` mostra só a mais nova.
R7. Depois de uma volta bem-sucedida, a versão usada sai do topo. Um novo `voltar` mostra a guardada antes dela.
R8. Mostra: nome, versão atual, versão de destino, data em que foi guardada (`AAAA-MM-DD`) e o código do plano, quando existe. Sem versão, cada lado mostra os 7 primeiros caracteres do commit, ou `?`.
R9. Quando o tipo não volta sozinho (`how: pagina`), avisa que o gerenciador vai abrir a página da versão.
R10. Abre a janela em `/?voltar=<chave codificada>` e, só depois que ela abriu, diz "Confirme a volta no gerenciador". Se a janela não abre, essa frase não sai e a saída é 1.
R11. Não aceita nenhuma opção. `--sem-janela` é recusado com erro de uso. A ajuda (`voltar -h` e a ajuda geral) mostra `voltar <id ou chave>`, com um exemplo por id e outro por chave (`skill:<nome>`).
R12. A chamada ao agente espera no máximo 30 s, contando a leitura da resposta. Tempo esgotado (`não respondeu em 30 s`), também quando o agente manda o cabeçalho e trava antes dos dados, falha de rede (`não consegui falar com o agente`), resposta que não é JSON e resposta com erro (a frase do agente) saem como `Não consegui ler o estado do agente: …`, com a dica `agente status`, e saída 1, sem exceção e sem abrir a janela.
R13. A garantia de que o terminal não muda nada está no agente: o RPC `rollback` só roda com a confirmação da janela; sem ela, guarda o pedido e recusa.
R14. A janela só aceita em `?voltar=` chaves que casam com `^[\w:@./-]{1,200}$`. Outra chave é ignorada sem aviso.

## Arquivos

- `packages/cli/src/commands/voltar.ts:26` — `rpcDoAgente`, a chamada e as frases de erro
- `packages/cli/src/commands/voltar.ts:52` — `acharVolta`
- `packages/cli/src/commands/voltar.ts:70` — `voltar`
- `packages/cli/src/commands/voltar.ts:96` — `cmdVoltar`
- `packages/cli/src/args.ts:18` — apelido `rollback`; `args.ts:76`, nenhuma opção
- `packages/cli/src/commands/abrir.ts:40` — `abrirEm`, abre a janela
- `apps/gerenciador/src/agente/controller.ts:79` — `previous`, só o que tem jeito de voltar
- `apps/gerenciador/src/agente/versoes.ts:60`, `:256`, `:202`, `:280` — `capturar`, `antesDeAtualizar`, `todas`, `usada`
- `apps/gerenciador/src/agente/rpc.ts:150` — RPC `rollback`, com `naJanela`
- `apps/gerenciador/src/interface/src/pedido-da-url.ts:26` — leitura de `?voltar=`

## Testes

- `packages/cli/test/voltar.test.ts` — por chave, por id, sem versão guardada, só a chamada `boot`, caminho aberto e texto mostrado. Sem teste para agente desligado e `how: pagina`.
- `packages/cli/test/flags-e-erros.test.ts` — tempo esgotado (também na leitura da resposta), rede, resposta que não é JSON e erro do agente (R12), a frase de confirmar só depois de a janela abrir (R10), a mensagem de uso (R1) e a ajuda com id e chave (R11)

## Falhas conhecidas

- `abrirEm` lê `flags.semJanela` (`packages/cli/src/commands/abrir.ts:44`), que o `voltar` nunca recebe (`packages/cli/src/args.ts:76`): a janela sempre abre.
- suspeita: uma chave com caractere fora de `^[\w:@./-]` (por exemplo, espaço no nome da pasta de uma skill, `skill:<nome>`) é ignorada em silêncio pela janela (`apps/gerenciador/src/interface/src/pedido-da-url.ts:26`), depois de o terminal mandar confirmar nela.
