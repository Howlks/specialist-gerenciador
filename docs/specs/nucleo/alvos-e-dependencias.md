# Alvos e dependências

> Estado: pronto · Área: núcleo

## O que faz

Transforma o que a pessoa digitou (ids, packs, códigos) na lista final de itens, com as dependências na ordem certa. Também sugere ids parecidos quando o alvo não existe.

## Regras

R1. Alvos aceitos: id de item, `combo:<id>`, `pacote:<id>`, `pack:<id>`, id de pack puro e código `SA-`, `PLUG-` ou `PAC-`.
R2. A leitura ignora maiúsculas e espaços nas pontas. Alvo vazio é pulado.
R3. Quando um id é de item e de pack ao mesmo tempo, o item ganha.
R4. Pack vira os itens de `mods`, na ordem do pack. A lista final não repete id.
R5. Código que não decodifica vira `unknown` do tipo `code`.
R6. Código com id fora do catálogo: os ids conhecidos entram e cada id desconhecido vira `unknown` do tipo `item`, com `fromCode`.
R7. `resolveTargets` devolve `ids`, `unknown` e `used` (packs e códigos usados).
R8. `resolveDeps` põe cada dependência antes de quem precisa dela.
R9. `why[dep]` diz quem puxou a dependência que a pessoa não escolheu.
R10. Ciclo de dependência não trava: um item em visita não é visitado de novo.
R11. `suggest` devolve até 3 sugestões: id que contém o texto (3 pontos), nome que contém (2), distância de edição até `max(1, tamanho/4)` (1). Empate: mais estrelas.
R12. Sugestão de pack sai como `combo:<id>`.

## Arquivos

- `packages/core/src/resolve.ts:14` — `resolveTargets`
- `packages/core/src/resolve.ts:59` — `resolveDeps`
- `packages/core/src/resolve.ts:94` — `suggest`

## Testes

- `packages/core/test/core.test.ts` — dependências, alvos e combos, sugestões

## Falhas conhecidas

- O conector MCP tem outra leitura de alvos (`expandIds`, `packages/cli/src/mcp/tools.ts:143`), com regras parecidas e código próprio. As duas podem divergir.
