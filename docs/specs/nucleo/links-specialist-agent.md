# Links specialist-agent://

> Estado: pronto · Área: núcleo

## O que faz

Lê e monta os links que o site abre com um clique. O sistema entrega o link ao comando `specialist-gerenciador link`, que liga o agente se ele estiver parado e abre o gerenciador no plano ou na confirmação. Nada roda sem a pessoa confirmar na janela. O lado do site está em `docs/specs/site/um-clique.md`.

## Regras

R1. Formato: `specialist-agent://<ação>?ids=<alvo>,<alvo>`.
R2. Ações aceitas: `instalar`, `remover`, `desligar`.
R3. Alvos aceitos: id de item do catálogo (`^[a-z0-9][a-z0-9._-]{0,63}$`), `combo:<id do pack>` e código `SA-` seguido de 2 a 1800 caracteres `[A-Za-z0-9_-]` (o código inteiro tem de 5 a 1803).
R4. O link é recusado inteiro (`null`) quando qualquer parte foge da lista permitida.
R5. Os espaços nas pontas do link são tirados antes de tudo. Depois disso, recusa: mais de 2048 caracteres; espaço, caractere de controle, aspas, crase, `<`, `>` ou barra invertida no texto cru.
R6. Recusa: usuário, senha, porta ou `#` com conteúdo; caminho diferente de vazio ou `/`; qualquer parâmetro além de um único `ids`. `@`, `:` e `#` vazios passam, porque o `URL` os lê como vazios.
R7. Recusa: nenhum alvo, mais de 60 alvos (os repetidos contam), ou mais de 200 itens depois de expandir.
R8. Recusa: id ou pack fora do catálogo; código `SA-` que não decodifica em nenhum id ou que tem algum id fora do catálogo.
R9. `lerLink` devolve `acao`, `alvos` e `ids`, sem repetir. Ids e combos vão para `alvos` em minúscula; o código `SA-` vai como veio. `ids` são os itens que os alvos pedem.
R10. `montarLink` codifica cada alvo com `encodeURIComponent` e junta com vírgula.
R11. `caminhoDoPedido`: instalar vira `/?instalar=<ids>`; com mais de 30 ids vira `/?codigo=SA-...`. Remover e desligar viram `/?remover=` e `/?desligar=`.
R12. O comando `link` aceita exatamente um argumento. Só as opções de todo comando passam: `--ajuda` (`-h`) mostra a ajuda e sai com 0; com `--versao` (`-v`) o link roda normalmente. Qualquer outra opção ou argumento a mais sai com 1.
R13. O registro do protocolo é só para o usuário: `HKCU\Software\Classes\specialist-agent` no Windows, applet `Specialist Agent Link.app` em `~/.specialist-agent/agente` no Mac, `.desktop` com `xdg-mime` no Linux.
R14. Ação, id e combo não diferenciam maiúscula de minúscula. O código diferencia: só `SA-` maiúsculo vale, e `PLUG-` e `PAC-` são recusados.
R15. O valor de `ids` é decodificado (`%20` e `+` viram espaço), cortado nas vírgulas, e cada parte perde os espaços das pontas. Partes vazias (`a,,b`) são ignoradas.
R16. Link válido: mostra a ação e os ids no terminal e chama `abrirEm` com o `caminhoDoPedido`. Link inválido: mostra "Link inválido" e sai com 1.
R17. O comando registrado: no Windows `"<node>" "<carregador>" link "%1"`; no Mac o applet recebe o link por `on open location` e passa `quoted form` ao `link`; no Linux `Exec=... "link" %u`, com `%u` sem aspas.
R18. Ao desinstalar e com `--sem-protocolo`, o registro sai: no Windows a chave do HKCU é apagada; no Mac `lsregister -u` e o applet apagado; no Linux o `.desktop` apagado e a linha do esquema tirada do `mimeapps.list`.
R19. No Mac, se o `osacompile` falhar, a instalação segue sem o link e avisa que os links não foram registrados.

## Arquivos

- `packages/core/src/link.ts:38` — `lerLink`
- `packages/core/src/link.ts:83` — `montarLink` e `caminhoDoPedido` (linha 88)
- `packages/cli/src/commands/link.ts:11` — comando `link`
- `packages/cli/src/args.ts:126` — `checkFlags`, que sempre aceita `ajuda` e `versao`
- `packages/cli/src/agente/sistemas.ts:14` — chave e comando do protocolo no Windows (linhas 82 e 97)
- `packages/cli/src/agente/sistemas.ts:172` — applet do Mac e `.desktop` do Linux (linha 230)
- `packages/cli/src/agente/instalacao.ts:130` — `registrarProtocolo` e `tirarProtocolo` (linha 154)

## Testes

- `packages/core/test/link.test.ts` — lista permitida, limites, minúscula, códigos, `PLUG-` recusado
- `packages/cli/test/protocolo.test.ts` — registro e remoção por sistema, falha do `osacompile`, comando `link` com sobra e `--tudo`
- Sem teste: espaço nas pontas, `#`/`@`/`:` vazios, `--ajuda` e `--versao` no `link`.

## Falhas conhecidas

- `link <url> --versao` não é recusado: `checkFlags` aceita `versao` em todo comando (`packages/cli/src/args.ts:127`), embora o comentário diga que o link não tem opção (`packages/cli/src/args.ts:74`). A opção é ignorada e o link roda.
- O site não gera link `desligar`; a ação existe só no leitor.
