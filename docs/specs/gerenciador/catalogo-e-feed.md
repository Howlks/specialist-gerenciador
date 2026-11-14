# Catálogo e feed dentro do agente

> Estado: pronto · Área: gerenciador

## O que faz

O agente carrega o catálogo e o feed do site para mostrar na janela. Usa o que veio no pacote e troca pelo do site quando há um mais novo. O feed traz a versão do agente, o afiliado de nuvem e os links de apoio.

## Regras

R1. Catálogo ao ligar: o do pacote (`dist/catalog.json`) ou o do cache (`~/.specialist-agent/catalog.json`), o que tiver `atualizadoEm` maior. Cache estragado é ignorado.
R2. Catálogo do site: `<site do catálogo>/catalog.json`, limite de 15 s. Só é aceito se for válido e mais novo; aí é gravado no cache e a janela recebe o evento `catalog`.
R3. Feed ao ligar: o do cache (`~/.specialist-agent/app-feed.json`) ou o do pacote, o de `geradoEm` maior.
R4. Feed do site: `<site do catálogo>/app.json`, limite de 15 s. Só é aceito com `versao: 1`; aí é gravado e a janela recebe o evento `feed`.
R5. Os dois são buscados ao ligar e uma vez por dia. `SA_NO_NET` desliga.
R6. Chegando catálogo novo, o agente refaz o scan, porque a ligação ao catálogo pode mudar.
R7. Idioma: com inglês, os textos do item vêm do bloco `en`, quando existem (nome, resumo, o que faz, como usar, nota e mensagens de instalação).
R8. Afiliado de nuvem: aparece em Meu PC e na gaveta de um item que não roda, sempre com o aviso de link de afiliado. Sem `afiliados.nuvem.url` no feed, some.
R9. Apoio: o link "Apoiar" leva para `<site>/apoie`. Cursos: o link só aparece com `cursos` no feed.
R10. O gerenciador não mostra anúncio nem patrocínio. Nada do feed muda a ordem, as estrelas ou as sugestões.
R11. A atualização do próprio agente lê outro endereço, fixo (veja `atualizacao-do-agente.md`).

## Arquivos

- `apps/gerenciador/src/agente/catalog.ts:25` — catálogo do pacote ou do cache
- `apps/gerenciador/src/agente/catalog.ts:41` — catálogo do site
- `apps/gerenciador/src/agente/catalog.ts:58` — tradução do item
- `apps/gerenciador/src/agente/catalog.ts:141` — feed
- `apps/gerenciador/src/agente/controller.ts:179` — leitura diária
- `apps/gerenciador/src/interface/src/features/shell/SideFoot.tsx:9` — apoio, cursos e site
- `apps/gerenciador/src/interface/src/features/pc/CloudOffer.tsx:8` — afiliado de nuvem

## Testes

- `apps/gerenciador/tests/agente/core.test.ts` — o catálogo do app e o cache só quando é mais novo; tradução do item.
- O feed não tem teste próprio.

## Falhas conhecidas

- O catálogo baixado não tem hash nem assinatura: só https e validação de formato. Quem controlar o site troca os comandos de instalação de todos os itens.
- O `site` vem de dentro do próprio catálogo. Um catálogo aceito com outro `site` muda de onde vêm os próximos catálogos e o feed. `apps/gerenciador/src/agente/catalog.ts:42`
- O feed é aceito sem conferir os campos, além de `versao: 1`. A URL do afiliado vai direto para um link. `apps/gerenciador/src/agente/catalog.ts:153`
- Com o site fora do ar, o agente fica com o catálogo do pacote, sem aviso de que está velho.
