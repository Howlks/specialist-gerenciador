# Códigos de setup

> Estado: pronto · Área: núcleo

## O que faz

Transforma uma lista de ids num código curto para compartilhar (`SA-...`) e lê o código de volta. O site, o gerenciador, o terminal e a vitrine da comunidade usam `encodeSetup` e `decodeCode`. Os links `specialist-agent://` aceitam só uma parte do formato: `SA-` em maiúsculas, base64url e de 2 a 1800 caracteres (veja `specialist-agent-links.md`).

## Regras

R1. `encodeSetup(ids)` gera `SA-` mais o base64url (sem `=`) dos ids juntados por vírgula. O segundo argumento troca o prefixo por qualquer texto. Não valida os ids nem tira repetidos.
R2. A leitura aceita também os prefixos antigos `PLUG-` e `PAC-`. Os três prefixos valem em qualquer caixa (`sa-`, `Plug-`).
R3. `isSetupCode` tira os espaços das pontas e casa `/^(SA|PLUG|PAC)-[A-Za-z0-9_+/-]+={0,2}$/i`. Confere só a forma: `SA-A` é código para ela, mas `decodeCode('SA-A')` devolve `[]`.
R4. `decodeCode` devolve os ids na ordem, sem repetir.
R5. `decodeCode` devolve `[]` quando o texto não casa a forma de R3, o base64 não decodifica, a lista fica vazia ou algum id fica fora de `^[a-z0-9][a-z0-9._-]{0,63}$`: um id ruim invalida o código inteiro. Aceita base64url e base64 padrão (`+`, `/`, `=`).
R6. O código não confere se os ids existem no catálogo. Quem chama decide (veja `targets-and-dependencies.md` e `specialist-agent-links.md`).
R7. O build recusa id de item ou de pack que comece com `sa-`, `pac-` ou `plug-`, em qualquer caixa, para um id nunca ser lido como código.
R8. Antes de conferir os ids, `decodeCode` separa por vírgula, tira os espaços das pontas de cada id e descarta pedaço vazio: `a,,b` vira `['a','b']` e `a,` vira `['a']`.
R9. `decodeCode` não limita o tamanho do código nem a quantidade de ids.

## Arquivos

- `packages/core/src/codes.ts:6` — forma do código (`CODE_RE`) e formato do id (`ITEM_RE`, :7)
- `packages/core/src/codes.ts:21` — `encodeSetup`
- `packages/core/src/codes.ts:25` — `isSetupCode`
- `packages/core/src/codes.ts:30` — `decodeCode`; só usa `btoa`, `atob` e `TextEncoder` (:9-19), sem `Buffer`
- `scripts/validar.mjs:24` — `validarId`, que recusa id com prefixo de código (:26); chamada para itens em :160 e para packs em :186
- `apps/web/src/lib/codigos.ts:6` — o site gera o código com o prefixo de `marca.prefixoCodigo`
- `scripts/comunidade.mjs:25` — `codigoDaIssue` tira o código do texto da issue

## Testes

- `packages/core/test/core.test.ts:84` — ida e volta, `PLUG-`, `PAC-`, `sa-`, código do site antigo, forma inválida (`SA-%%%`), id estranho, `isSetupCode`
- `packages/core/test/isomorfico.test.ts` — o código é igual ao base64url do `Buffer` do Node, outro prefixo, forma inválida (`SA-***`)
- `apps/web/test/dados.test.ts:127-139` — R7, e `isSetupCode('sa-tools')` verdadeiro
- `packages/core/test/link.test.ts` — código `SA-` nos links; `PLUG-` recusado no link
- `apps/gerenciador/tests/agente/versoes.test.ts:53` — o código das versões anteriores volta para os ids
- Sem teste: base64 que não decodifica (`SA-A`) e lista vazia (R5), pedaço vazio e espaço em volta do id (R8), e R9.

## Falhas conhecidas

- `scripts/comunidade.mjs:25` extrai o código com `/\b(?:SA|PLUG|PAC)-[A-Za-z0-9_-]+/i`, sem `+`, `/` e `=`. Um código colado em base64 padrão sai cortado e a vitrine lê outra lista ou `[]`.
- `apps/web/src/lib/codigos.ts:6` aceita qualquer `marca.prefixoCodigo` (`apps/web/src/lib/config.ts:52`). Um prefixo fora de `SA`, `PLUG` e `PAC` gera código que `decodeCode` não lê (`packages/core/src/codes.ts:6`).
- `packages/core/src/codes.ts:21` não valida os ids: um id fora do formato gera um código que depois decodifica para `[]`.
