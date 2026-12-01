# Estado local do navegador

> Estado: pronto · Área: site

## O que faz
Guarda no navegador o que a pessoa escolheu: setup, itens que já tem, PC, idioma, filtro e preferências.
Não existe servidor. Sem `localStorage`, o estado vale só na aba aberta.

## Regras

R1. Uma chave só: `localStorage['specialist-agent-v1']`. Campos: `setup`, `have`, `pc`, `termo`, `notice`, `os`, `f`, `lang`, `tema`, `incl`.
R2. Na leitura, cada campo é conferido. O que não serve volta ao padrão: lista vazia, `''`, `false` ou `null` (`f`).
R3. Na leitura, `setup` e `have` ficam só com ids que existem no catálogo, sem repetição. Na gravação não há filtro: `alternar` e `adicionar` só aceitam ids do catálogo, mas `trocarTudo` grava a lista como vem (`useSetup.ts:33`).
R4. `os` aceita `win` ou `mac`. `pc.os` aceita `win`, `mac`, `linux` ou `mobile`.
R5. Na leitura, `pc.disco` só entra com 1 a 5 dígitos; fora disso o campo sai do `pc`. Na gravação, `mudarCampo` grava o valor escolhido sem conferir (`DialogoPC.tsx:22`).
R6. Campos desconhecidos (de versões antigas) são preservados na gravação. Eles são lidos uma vez, na primeira leitura da aba.
R7. Toda mudança passa por `mudarEstado`: grava o JSON inteiro (campos desconhecidos e estado atual) e avisa as telas. Se a função devolve o mesmo objeto, nada é gravado nem avisado.
R8. No build e na hidratação vale o estado inicial vazio. O salvo entra depois.
R9. Erro de leitura ou de gravação é engolido: nada quebra em aba anônima. JSON inválido é lido como `null`.
R10. A conta Google usa outras duas chaves: `sa-conta` e `sa-perfil` (ver [site-google-account.md](site-google-account.md)).
R11. `pc.brand` aceita `nvidia`, `amd`, `intel`, `apple` ou `none`. `pc.src` aceita `auto`, `manual` ou `ia`. `pc.note` só entra se for objeto com `k` em texto. `pc.lap` vira 0 ou 1. `pc.vram`, `pc.ram` e `pc.gpu` aceitam qualquer texto.
R12. Nomes de placa de versões antigas: `Chip Apple`, `Intel integrada` e `Radeon integrada` viram `''`. O sufixo `(notebook)` sai do nome e `pc.lap` vira 1.
R13. `lang` passa por `normLang`: só os 2 primeiros caracteres, sem espaço e em minúsculas; vale `pt` ou `en`. `tema` aceita qualquer texto. `termo`, `notice` e `incl` viram booleano. `f` só entra se for objeto.
R14. `salvarPC` grava o `pc` e troca `os` quando `pc.os` é `win` ou `mac`.
R15. Na primeira visita (`pc.src` vazio), `detectarNaPrimeiraVisita` detecta o PC e grava `src` `auto` se achou a marca, senão `''`. Se `os` está vazio, vira `mac` quando `pc.os` é `mac`; senão, `win`.
R16. O script antes da primeira pintura lê `lang` direto da mesma chave, fora de `estado.ts`, com a mesma regra de `normLang` (ver [language.md](language.md)).

## Arquivos

- `apps/web/src/lib/armazenamento.ts:2` — chave e leitura/gravação protegidas
- `apps/web/src/lib/estado.ts:89` — `limparEstado`, a conferência de cada campo
- `apps/web/src/lib/estado.ts:71` — `limparPC`, campos do PC e nomes antigos de placa
- `apps/web/src/lib/estado.ts:65` — `listaIds`, filtro pelos ids do catálogo
- `apps/web/src/lib/estado.ts:107-110` — `carregar` e `extras`, os campos antigos preservados
- `apps/web/src/lib/estado.ts:122` — `mudarEstado`
- `apps/web/src/lib/i18n/detectar.ts:12` — `normLang`
- `apps/web/src/features/meu-pc/usePC.ts:18-23` — `salvarPC` e `detectarNaPrimeiraVisita`
- `apps/web/src/lib/i18n/script-idioma.ts:7` — leitura de `lang` antes da pintura
- `packages/sync/src/web.ts:64` — chave `sa-conta`

## Testes

- `apps/web/test/explorar.test.tsx:49` — filtro gravado por `mudarEstado` volta ao abrir o Explorar (em memória, sem reler o `localStorage`)
- `apps/web/test/preparar.ts` — limpa o `localStorage` e o estado em memória antes de cada arquivo
- `apps/web/test/logica.test.ts:115` testa `doSalvo` e `paraSalvar`, o formato do filtro do Explorar, não o estado salvo.
- Sem teste de `limparEstado`, `limparPC`, `extras`, da chave nem da leitura e gravação protegidas.

## Falhas conhecidas

- Sem sincronia entre abas: não há ouvinte de `storage` em `apps/web/src`. O estado é lido uma vez por aba (`apps/web/src/lib/estado.ts:110-116`) e a última aba que grava apaga a mudança da outra (`apps/web/src/lib/estado.ts:127`).
- `extras` fica preso à primeira leitura: um campo novo gravado por outra aba depois disso se perde na próxima gravação. `apps/web/src/lib/estado.ts:113`
- `setup` e `pc.disco` não são conferidos na gravação; um valor fora da regra fica salvo até a próxima leitura o descartar. `apps/web/src/features/setup/useSetup.ts:33`, `apps/web/src/features/meu-pc/DialogoPC.tsx:22`
