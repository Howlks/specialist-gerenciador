# Códigos de setup

> Estado: pronto · Área: núcleo

## O que faz

Transforma uma lista de ids num código curto para compartilhar (`SA-...`) e lê o código de volta. O site, o gerenciador, o terminal, os links e a vitrine da comunidade usam o mesmo formato.

## Regras

R1. O código é `SA-` mais o base64url (sem `=`) dos ids separados por vírgula.
R2. A leitura aceita também os prefixos antigos `PLUG-` e `PAC-`, em qualquer caixa.
R3. `isSetupCode` casa `^(SA|PLUG|PAC)-[A-Za-z0-9_+/-]+={0,2}$`.
R4. `decodeCode` devolve os ids na ordem, sem repetir.
R5. Base64 inválido, lista vazia ou qualquer id fora de `^[a-z0-9][a-z0-9._-]{0,63}$` devolve `[]`: um id ruim invalida o código inteiro.
R6. O código não confere se os ids existem no catálogo. Quem chama decide (veja `alvos-e-dependencias.md` e `links-specialist-agent.md`).
R7. O build recusa id de item ou de pack que comece com `sa-`, `pac-` ou `plug-`, para um id nunca ser lido como código.

## Arquivos

- `packages/core/src/codes.ts:21` — `encodeSetup`
- `packages/core/src/codes.ts:30` — `decodeCode`
- `scripts/validar.mjs:23` — recusa de id com prefixo de código

## Testes

- `packages/core/test/core.test.ts` — ida e volta, códigos antigos, código inválido
- `packages/core/test/isomorfico.test.ts` — funciona sem `Buffer`

## Falhas conhecidas

- Nenhuma conhecida.
