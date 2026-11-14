# CLI: voltar

> Estado: pronto · Área: núcleo

## O que faz

`specialist-agent voltar <id ou chave>` mostra para qual versão um item volta e abre o gerenciador na confirmação. O terminal não muda nada: a volta só roda depois do clique na janela.

## Regras

R1. Aceita exatamente um argumento. Outro número de argumentos é erro de uso.
R2. Exige o agente ligado. Desligado: mensagem `agente iniciar` e saída 1.
R3. Lê o estado do agente pela chamada `boot`, com o código secreto de `agente.json` no cabeçalho `Authorization: Bearer`.
R4. Procura primeiro pela chave exata da entrada; depois pelo id do catálogo (a primeira entrada dele com versão guardada).
R5. Sem versão anterior guardada: avisa e sai com 1. A versão é guardada a cada atualização feita pelo gerenciador.
R6. Mostra: nome, versão atual, versão de destino, data em que foi guardada e o código do plano, quando existe.
R7. Quando o tipo não volta sozinho (`how: pagina`), avisa que o gerenciador vai abrir a página da versão.
R8. Abre o gerenciador em `/?voltar=<chave codificada>`.
R9. A chamada ao agente espera no máximo 30 s.

## Arquivos

- `packages/cli/src/commands/voltar.ts:31` — `acharVolta`
- `packages/cli/src/commands/voltar.ts:47` — `voltar`
- `packages/cli/src/commands/voltar.ts:64` — `cmdVoltar`

## Testes

- `packages/cli/test/voltar.test.ts` — por chave, por id, sem versão guardada

## Falhas conhecidas

- Nenhuma conhecida neste comando. As regras de como cada tipo volta estão em `docs/specs/gerenciador/`.
