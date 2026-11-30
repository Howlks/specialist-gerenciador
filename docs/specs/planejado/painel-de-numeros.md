# Painel de números

> Estado: planejado · Área: operação

## O que faz

Toda semana uma Action junta os números públicos do projeto num arquivo versionado, `data/numeros.json`: downloads, estrelas, issues e packs enviados. Serve para decidir com dado o que construir a seguir. Nada vem do computador de ninguém.

## Regras

R1. `node scripts/numeros.mjs` grava uma linha por semana em `data/numeros.json`: `{ versao: 1, semanas: [{ semana, em, npm, releases, releasesNaSemana, estrelas, forks, issuesAbertas, packsEnviados, packsAprovados, itens, packs }] }`. `semana` é `AAAA-Www` (ISO) e `em` é a data do dia.
R2. `npm`: downloads da última semana, de `https://api.npmjs.org/downloads/point/last-week/specialist-agent`. `releases`: soma do `download_count` de todos os arquivos das Releases. `releasesNaSemana`: a diferença para a semana anterior, ou `null` na primeira linha.
R3. `estrelas`, `forks` e `issuesAbertas` vêm da API do GitHub, do repositório de `GITHUB_REPOSITORY`. `packsEnviados` conta as issues com o rótulo `pack`, abertas e fechadas. `packsAprovados` conta `data/comunidade.json`. `itens` e `packs` contam o catálogo.
R4. Número que não veio (erro, limite de chamadas, resposta fora do formato) fica `null` naquela semana. O script não repete o valor antigo. Se nenhuma fonte de rede respondeu, sai com erro e não grava.
R5. Rodar de novo na mesma semana troca a linha dela. O arquivo guarda as 104 semanas mais novas, da mais antiga para a mais nova.
R6. O script usa `GITHUB_TOKEN` ou `GH_TOKEN` quando existe, sem outro segredo. Não lê estatística de visita nem dado de pessoa.
R7. Resposta 403, 429 ou 5xx: espera e tenta até 4 vezes, como `operacao/atualizacao-de-estatisticas.md` R7.
R8. Action "Painel de números": agenda semanal e "Run workflow". Só roda sozinha com `SA_AUTOMACAO=ligada`. Permissão `contents: write`, limite de 10 minutos, grupo de concorrência `catalogo`. Faz commit só de `data/numeros.json`.
R9. O build copia o arquivo para `catalog/numeros.json` e o site serve em `/numeros.json`. Muda `site/rotas-e-exportacao.md` R3. Nenhuma página nova nesta spec.

## Arquivos

- `scripts/numeros.mjs` (novo) — fontes, junção e limite de semanas (R1 a R7)
- `.github/workflows/numeros.yml` (novo) — Action, com a trava de `.github/workflows/atualizar-catalogo.yml:21` (R8)
- `scripts/dados.mjs:37` — `gerarDados` leva os números para `catalog/` (R9)
- `apps/web/src/app/numeros.json/route.ts` (novo), no molde de `apps/web/src/app/cursos.json/route.ts` (R9)
- `data/numeros.json` (novo) — arquivo versionado; `data/comunidade.json` — fonte de `packsAprovados` (R3)
- `docs/specs/operacao/travas-e-segredos.md` — a Action entra na lista de R1

## Testes

- `tests/test-numeros.mjs` (novo), com `fetch` falso — linha completa; fonte que falha vira `null`; todas falham e nada é gravado; mesma semana troca a linha; 105 semanas viram 104; `releasesNaSemana` na primeira linha; nova tentativa em 429 (R1 a R7).
- `apps/web/test/exportacao.test.ts` — `/numeros.json` igual a `catalog/numeros.json` (R9).
- A Action (R8) não tem teste, como as outras.

## Falhas conhecidas

- Hoje esses números só existem nas telas do GitHub e do npm: nenhum arquivo do projeto os guarda, e o relatório semanal de estrelas só sai no log (`scripts/atualizar.mjs:141`).
- `releases` soma instalação nova e atualização automática: o GitHub não separa as duas.
- O download do npm conta robô e espelho junto com gente.
- O robô faz push direto na branch do produto, como "Atualizar catálogo" (`operacao/atualizacao-de-estatisticas.md`, "Falhas conhecidas").
- Fora desta spec: visitas do site (`operacao/travas-e-segredos.md` R21); contagem por item instalado (`planejado/ranking-por-instalacao.md`); página que mostra os números.
