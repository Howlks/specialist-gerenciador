# Links specialist-agent://

> Estado: pronto · Área: núcleo

## O que faz

Lê e monta os links que o site abre com um clique. O sistema entrega o link ao comando `specialist-agent link`, que abre o gerenciador na confirmação. Nada roda sem a pessoa confirmar na janela.

## Regras

R1. Formato: `specialist-agent://<ação>?ids=<alvo>,<alvo>`.
R2. Ações aceitas: `instalar`, `remover`, `desligar`.
R3. Alvos aceitos: id de item do catálogo, `combo:<id do pack>` e código `SA-` (2 a 1800 caracteres).
R4. O link é recusado inteiro (`null`) quando qualquer parte foge da lista permitida.
R5. Recusa: mais de 2048 caracteres; espaço, caractere de controle, aspas, crase, `<`, `>` ou barra invertida.
R6. Recusa: usuário, senha, porta, `#`, caminho diferente de vazio ou `/`, e qualquer parâmetro além de um único `ids`.
R7. Recusa: nenhum alvo, mais de 60 alvos, ou mais de 200 itens depois de expandir.
R8. Recusa: id ou pack fora do catálogo, e código `SA-` com algum id fora do catálogo.
R9. `lerLink` devolve `acao`, `alvos` (como vieram, sem repetir) e `ids` (itens, sem repetir).
R10. `montarLink` codifica cada alvo com `encodeURIComponent` e junta com vírgula.
R11. `caminhoDoPedido`: instalar vira `/?instalar=<ids>`; com mais de 30 ids vira `/?codigo=SA-...`. Remover e desligar viram `/?remover=` e `/?desligar=`.
R12. O comando `link` aceita exatamente um argumento e nenhuma opção.
R13. O registro do protocolo é só para o usuário: `HKCU\Software\Classes` no Windows, applet em `~/.specialist-agent/agente` no Mac, `xdg-mime` no Linux.

## Arquivos

- `packages/core/src/link.ts:38` — `lerLink`
- `packages/core/src/link.ts:83` — `montarLink`
- `packages/core/src/link.ts:88` — `caminhoDoPedido`
- `packages/cli/src/commands/link.ts:11` — comando `link`
- `packages/cli/src/agente/sistemas.ts:14` — chave do protocolo no Windows

## Testes

- `packages/core/test/link.test.ts` — lista permitida, limites, códigos
- `packages/cli/test/protocolo.test.ts` — registro por sistema e comando `link`

## Falhas conhecidas

- O site não gera link `desligar`; a ação existe só no leitor.
