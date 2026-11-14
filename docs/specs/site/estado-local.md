# Estado local do navegador

> Estado: pronto · Área: site

## O que faz
Guarda no navegador o que a pessoa escolheu: setup, itens que já tem, PC, idioma, filtro e preferências.
Não existe servidor. Sem `localStorage`, o estado vale só na aba aberta.

## Regras
R1. Uma chave só: `localStorage['specialist-agent-v1']`. Campos: `setup`, `have`, `pc`, `termo`, `notice`, `os`, `f`, `lang`, `tema`, `incl`.
R2. Na leitura, cada campo é conferido. O que não serve volta ao padrão.
R3. `setup` e `have` ficam só com ids que existem no catálogo, sem repetição.
R4. `os` aceita `win` ou `mac`. `pc.os` aceita `win`, `mac`, `linux` ou `mobile`.
R5. `pc.disco` só entra com 1 a 5 dígitos.
R6. Campos desconhecidos (de versões antigas) são preservados na gravação.
R7. Toda mudança passa por `mudarEstado`: grava o JSON inteiro e avisa as telas.
R8. No build e na hidratação vale o estado inicial vazio. O salvo entra depois.
R9. Erro de leitura ou de gravação é engolido: nada quebra em aba anônima.
R10. A conta Google usa outras duas chaves: `sa-conta` e `sa-perfil` (ver [conta-google.md](conta-google.md)).

## Arquivos
- `apps/web/src/lib/armazenamento.ts:2` — chave e leitura/gravação protegidas
- `apps/web/src/lib/estado.ts:89` — `limparEstado`, a conferência de cada campo
- `apps/web/src/lib/estado.ts:65` — `listaIds`, filtro pelos ids do catálogo
- `apps/web/src/lib/estado.ts:122` — `mudarEstado`
- `apps/web/src/lib/estado.ts:107` — `extras`, os campos antigos preservados

## Testes
- `apps/web/test/logica.test.ts` — filtro salvo no formato atual e no antigo
- `apps/web/test/explorar.test.tsx` — filtro salvo volta ao abrir
- Sem teste direto de `limparEstado`.

## Falhas conhecidas
- Sem sincronia entre abas: o estado é lido uma vez por aba e não há ouvinte de `storage`. A última aba que grava apaga a mudança da outra. `apps/web/src/lib/estado.ts:110-129`
