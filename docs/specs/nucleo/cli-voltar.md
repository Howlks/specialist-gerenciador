# CLI: voltar

> Estado: pronto · Área: núcleo

## O que faz

`specialist-gerenciador voltar <id ou chave>` (apelido `rollback`) mostra para qual versão um item volta e abre o gerenciador na confirmação. O terminal não muda nada: a volta só roda depois do clique na janela.
Como cada tipo volta está em `docs/specs/gerenciador/voltar-ignorar-novidades.md`.

## Regras

R1. Aceita exatamente um argumento. Outro número de argumentos é erro de uso, com a mensagem `voltar <id do catálogo>` e saída 1.
R2. Exige o agente ligado. Desligado: mensagem `agente iniciar` e saída 1.
R3. Lê o estado do agente pela chamada `boot`, com o código secreto de `agente.json` no cabeçalho `Authorization: Bearer`. É a única chamada que o terminal faz.
R4. Procura primeiro pela chave exata da entrada; depois pelo id do catálogo, em minúsculas (a primeira entrada dele que está em `previous`).
R5. Sem a entrada em `previous`: avisa "Não há versão anterior guardada" e sai com 1. `previous` traz só itens com versão guardada e com jeito de voltar (`comoVolta` não nulo); antes do primeiro escaneamento, vem vazio.
R6. A versão é guardada pelo agente antes de cada atualização pedida ao gerenciador, só quando há commit, versão ou pacotes do pip válidos. Ficam até 5 por item; `previous` mostra só a mais nova.
R7. Depois de uma volta bem-sucedida, a versão usada sai do topo. Um novo `voltar` mostra a guardada antes dela.
R8. Mostra: nome, versão atual, versão de destino, data em que foi guardada (`AAAA-MM-DD`) e o código do plano, quando existe. Sem versão, cada lado mostra os 7 primeiros caracteres do commit, ou `?`.
R9. Quando o tipo não volta sozinho (`how: pagina`), avisa que o gerenciador vai abrir a página da versão.
R10. Diz "Confirme no gerenciador, que está abrindo" e abre a janela em `/?voltar=<chave codificada>`. Se a janela não abre, sai com 1.
R11. Não aceita nenhuma opção. `--sem-janela` é recusado com erro de uso.
R12. A chamada ao agente espera no máximo 30 s. Resposta com erro, tempo esgotado ou falha de rede lançam um erro comum, que o comando não trata.
R13. A garantia de que o terminal não muda nada está no agente: o RPC `rollback` só roda com a confirmação da janela; sem ela, guarda o pedido e recusa.
R14. A janela só aceita em `?voltar=` chaves que casam com `^[\w:@./-]{1,200}$`. Outra chave é ignorada sem aviso.

## Arquivos

- `packages/cli/src/commands/voltar.ts:31` — `acharVolta`
- `packages/cli/src/commands/voltar.ts:47` — `voltar`
- `packages/cli/src/commands/voltar.ts:64` — `cmdVoltar`
- `packages/cli/src/args.ts:18` — apelido `rollback`; `args.ts:76`, nenhuma opção
- `packages/cli/src/commands/abrir.ts:37` — `abrirEm`, abre a janela
- `apps/gerenciador/src/agente/controller.ts:75` — `previous`, só o que tem jeito de voltar
- `apps/gerenciador/src/agente/versoes.ts:59` — `capturar`, `antesDeAtualizar`, `todas`, `usada`
- `apps/gerenciador/src/agente/rpc.ts:159` — RPC `rollback`, com `naJanela`
- `apps/gerenciador/src/interface/src/main.tsx:35` — leitura de `?voltar=`

## Testes

- `packages/cli/test/voltar.test.ts` — por chave, por id, sem versão guardada, só a chamada `boot`, caminho aberto e texto mostrado. Sem teste para agente desligado, `how: pagina`, tempo de 30 s e erro do agente.

## Falhas conhecidas

- Erro na chamada `boot` (resposta não-ok, 30 s esgotados, rede) sai como exceção, sem mensagem amigável: `packages/cli/src/commands/voltar.ts:25` lança e `packages/cli/src/run.ts:130` relança.
- O terminal diz "Confirme no gerenciador, que está abrindo" (`packages/cli/src/commands/voltar.ts:60`) antes de abrir. Se `abrirEm` falha (`packages/cli/src/commands/abrir.ts:42`), a frase já saiu e o comando termina com 1.
- A mensagem de uso cita só `<id do catálogo>` (`packages/cli/src/commands/voltar.ts:65`), mas o comando também aceita a chave.
- `abrirEm` lê `flags.semJanela` (`packages/cli/src/commands/abrir.ts:41`), que o `voltar` nunca recebe (`packages/cli/src/args.ts:76`): a janela sempre abre.
- suspeita: uma chave com caractere fora de `^[\w:@./-]` (por exemplo, espaço no nome da pasta de uma skill, `skill:<nome>`) é ignorada em silêncio pela janela (`apps/gerenciador/src/interface/src/main.tsx:35`), depois de o terminal mandar confirmar nela.
