# Catálogo e feed dentro do agente

> Estado: pronto · Área: gerenciador

## O que faz

O agente carrega o catálogo e o feed do site para mostrar na janela. Usa o que veio no pacote e troca pelo do site quando há um mais novo. Do feed, a janela usa o afiliado de nuvem e a marca de cursos. O link de apoio e o do site vêm do catálogo.

## Regras

R1. Catálogo ao ligar: o do pacote (`dist/catalog.json`) ou o do cache (`~/.specialist-agent/catalog.json`), o que tiver `atualizadoEm` maior. No empate, fica o do pacote. Cache estragado é ignorado.
R2. Catálogo do site: `<site do catálogo>/catalog.json`, limite de 15 s. Só é aceito se for válido e com `atualizadoEm` maior que o atual; aí é gravado no cache e a janela recebe o evento `catalog`.
R3. Feed ao ligar: o do cache (`~/.specialist-agent/app-feed.json`) ou o do pacote, o de `geradoEm` maior. No empate, fica o do cache.
R4. Feed do site: `<site do catálogo>/app.json`, limite de 15 s. É aceito com `versao: 1`, sem olhar a data; aí sobrescreve o cache e a janela recebe o evento `feed`.
R5. Os dois são buscados ao ligar e uma vez por dia, primeiro o catálogo. O feed vem do `site` do catálogo que acabou de ser aceito, na mesma rodada. `SA_NO_NET` desliga.
R6. Chegando catálogo novo, o agente refaz o scan, porque a ligação ao catálogo pode mudar.
R7. Idioma: com inglês, os textos do item vêm do bloco `en`, quando existem (nome, resumo, o que faz, como usar, nota e mensagens de instalação).
R8. Afiliado de nuvem: aparece em Meu PC só quando há item que não roda, e na gaveta de um item que não roda. Sem `afiliados.nuvem.url` no feed, some. O aviso é `afiliados.avisoEn` (em inglês) ou `afiliados.aviso`, e sem eles o texto padrão `ad.affiliate`; texto só de espaços conta como ausente, e o aviso nunca fica vazio. O nome da nuvem vem de `afiliados.nuvem.nome`, padrão `GPU`.
R9. Apoio: o link "Apoiar" leva para `<site>/apoie`. Cursos: o link `<site>/#cursos` só aparece com `cursos` no feed. `<site>` é o `site` do catálogo, ou `https://specialistagent.com.br` quando falta.
R10. O gerenciador não mostra anúncio nem patrocínio. Do feed, a janela só lê `afiliados` e `cursos`; `apoio` e `app` não são usados. Nada do feed muda a ordem, as estrelas ou as sugestões.
R11. A atualização do próprio agente lê outro endereço, fixo (veja `atualizacao-do-agente.md`).
R12. Sem `site` no catálogo carregado, nem o catálogo nem o feed são buscados.
R13. Os links do afiliado, do apoio e dos cursos abrem no navegador do sistema só se forem `http` ou `https`.

## Arquivos

- `apps/gerenciador/src/agente/catalog.ts:25` — catálogo do pacote ou do cache
- `apps/gerenciador/src/agente/catalog.ts:41` — catálogo do site
- `apps/gerenciador/src/agente/catalog.ts:58` — tradução do item
- `apps/gerenciador/src/agente/catalog.ts:141` — feed do cache, do pacote e do site
- `apps/gerenciador/src/agente/controller.ts:248` — rodada de busca e leitura diária
- `apps/gerenciador/src/agente/inicio.ts:169` — busca ao ligar
- `apps/gerenciador/src/agente/sistema.ts:75` — endereços que podem abrir
- `apps/gerenciador/src/interface/src/features/shell/SideFoot.tsx:9` — apoio, cursos e site
- `apps/gerenciador/src/interface/src/features/pc/CloudOffer.tsx:8` — afiliado de nuvem (usado em `PcScreen.tsx:83` e `CatalogDetails.tsx:68`)
- `apps/gerenciador/src/interface/src/lib/catalog.ts:57` — site padrão da janela

## Testes

- `apps/gerenciador/tests/agente/core.test.ts` — o catálogo do app, o cache só quando é mais novo e o cache estragado ignorado; tradução do item.
- `apps/gerenciador/tests/interface/telas-instalados-descobrir.test.tsx` — aviso de afiliado em branco no feed cai no seguinte ou no padrão, nos dois idiomas (R8).
- O catálogo do site e o feed não têm teste.

## Falhas conhecidas

- O catálogo baixado não tem hash nem assinatura, só validação de formato. Quem controlar o site troca os comandos de instalação de todos os itens. `apps/gerenciador/src/agente/catalog.ts:48`
- O catálogo do site não exige https: `refreshCatalog` não usa o `downloadCatalog` do core (`packages/core/src/catalog.ts:157`), e `validateCatalog` não confere `site`. `apps/gerenciador/src/agente/catalog.ts:45`
- O `site` vem de dentro do próprio catálogo. Um catálogo aceito com outro `site`, até `http://`, muda de onde vêm os próximos catálogos e o feed. `apps/gerenciador/src/agente/catalog.ts:42`
- O feed é aceito sem conferir os campos, além de `versao: 1`. A URL do afiliado vai direto para um link, filtrada só por `http`/`https`. `apps/gerenciador/src/agente/catalog.ts:153`
- O feed do site não confere `geradoEm`: um feed mais velho sobrescreve o cache. `apps/gerenciador/src/agente/catalog.ts:154`
- O catálogo do pacote é lido fora do `try`. Se for inválido, ou se faltar o arquivo (o padrão `{"itens":[],"combos":[]}` não passa na validação), `loadCatalog` lança erro mesmo com cache válido. `apps/gerenciador/src/agente/catalog.ts:26`
- A variável `SPECIALIST_CATALOG_URL`, que o core respeita (`packages/core/src/catalog.ts:139`), é ignorada pelo gerenciador. `apps/gerenciador/src/agente/catalog.ts:42`
- Com o site fora do ar, o agente fica com o catálogo que tem, sem aviso de que está velho. `apps/gerenciador/src/agente/catalog.ts:52`
