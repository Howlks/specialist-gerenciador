# Alvos e dependências

> Estado: pronto · Área: núcleo

## O que faz

Transforma o que a pessoa digitou (ids, packs, códigos) na lista final de itens, com as dependências na ordem certa. Também sugere ids parecidos quando o alvo não existe.

## Regras

R1. Alvos aceitos: id de item, `combo:<id>`, `pacote:<id>`, `pack:<id>`, id de pack puro e código `SA-`, `PLUG-` ou `PAC-`.
R2. A leitura apara as pontas e pula alvo vazio ou nulo. Id de item, id de pack e o prefixo `combo:`/`pacote:`/`pack:` ignoram maiúsculas. No código, só o prefixo `SA-`/`PLUG-`/`PAC-` ignora maiúsculas; o resto respeita a caixa. O espaço depois de `combo:` não é aparado: `combo: metodo` vira `unknown`.
R3. Quando um id é de item e de pack ao mesmo tempo, o item ganha.
R4. Pack vira os itens de `mods`, na ordem do pack. A lista final não repete id.
R5. Código que não decodifica vira `unknown` do tipo `code`.
R6. Código com id fora do catálogo: os ids conhecidos entram e cada id desconhecido vira `unknown` do tipo `item`, com `fromCode`.
R7. `resolveTargets` devolve `ids`, `unknown` e `used` (packs e códigos usados).
R8. `resolveDeps` põe cada dependência antes de quem precisa dela.
R9. `why[dep]` diz quem puxou a dependência que a pessoa não escolheu.
R10. Ciclo de dependência não trava: um item em visita não é visitado de novo.
R11. `suggest` dá pontos ao texto normalizado (R18): 3 quando o id contém o texto ou o texto contém o id; 2 quando o nome normalizado contém o texto; 1 quando a distância de edição entre texto e id é no máximo `max(1, floor(tamanho do id / 4))`. Ordena por pontos e, no empate, por estrelas (pack tem 0 estrelas). Devolve até `limit` sugestões, 3 por padrão.
R12. Sugestão de pack sai como `combo:<id>`.

**Detalhes da leitura**

R13. A ordem de leitura é: prefixo `combo:`/`pacote:`/`pack:`, código, id de item, id de pack. Texto com formato de código (`sa-…`, `plug-…`, `pac-…`) nunca é lido como item nem como pack.
R14. Prefixo com pack inexistente vira `unknown` do tipo `combo`. Texto que não é item nem pack vira `unknown` do tipo `item`.
R15. `unknown.target` guarda o alvo aparado, com as maiúsculas de origem. No `unknown` que veio de código, `target` é o id decodificado e `fromCode` é o código.
R16. `used` do tipo `code` leva todos os ids decodificados, inclusive os que foram para `unknown`.
R17. Id pedido ou dependência fora de `byId` é descartado sem aviso. `why` ainda pode apontar para essa dependência.
R18. Em `suggest`, o texto perde o prefixo `combo:`/`pacote:`/`pack:` e é normalizado: sem acento, em minúsculas, com espaços juntados. Texto vazio depois disso devolve `[]`. O id do catálogo não é normalizado.
R19. O conector MCP (`expandIds`) usa `resolveTargets`: aceita os mesmos alvos, pula vazio e nulo, e devolve `ids`, `unknown` (com `kind` e `fromCode`) e `used`.

## Arquivos

- `packages/core/src/resolve.ts:14` — `resolveTargets`
- `packages/core/src/resolve.ts:59` — `resolveDeps`
- `packages/core/src/resolve.ts:94` — `suggest`
- `packages/core/src/codes.ts:6` — formato do código e caixa do prefixo
- `packages/core/src/text.ts:5` — `norm`, usada nas sugestões
- `packages/cli/src/mcp/tools.ts:143` — `expandIds`, a leitura do conector MCP com `resolveTargets`

## Testes

- `packages/core/test/core.test.ts:100` — dependências em cadeia e em ciclo, `why`
- `packages/core/test/core.test.ts:113` — alvos, combos, caixa do prefixo, código, sem repetir, sugestão por distância de edição
- `packages/cli/test/cli.test.ts:226` — `expandIds` com `combo:`, código e id em texto solto
- `packages/cli/test/flags-e-erros.test.ts` — `expandIds` com `pacote:`, vazio e nulo pulados, `unknown` com `kind` e `fromCode`, `install_plan` com `pacote:`, e o aviso do pack de uso avançado pedido por `pacote:` com os itens também num pack comum (R19)
- Sem teste: aparar, `used` de código, pontos 3 e 2 e normalização de `suggest`.

## Falhas conhecidas

- Dependência que não está no catálogo some sem aviso: o item entra sem ela e `why` aponta para um id que não está em `ids` (`packages/core/src/resolve.ts:66`, `:69`).
