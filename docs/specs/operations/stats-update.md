# Atualização de estatísticas

> Estado: pronto · Área: operação

## O que faz

`node scripts/atualizar.mjs` busca no GitHub os números de cada repositório do catálogo e grava `data/estatisticas.json`. A Action "Atualizar catálogo" roda isso toda segunda, junto com a varredura de segurança.

## Regras

R1. Lê os repositórios de `data/catalogo.json`, sem repetir.
R2. Usa `GITHUB_TOKEN` ou `GH_TOKEN`. Sem token, as chamadas saem sem autenticação.
R3. Caminho normal: GraphQL, 25 repositórios por consulta. Campos: estrelas, arquivado, último push, criação, licença SPDX, links de apoio, tamanho em disco e linguagem principal.
R4. Se o GraphQL falha em qualquer lote, todos os repositórios são refeitos pela busca REST (6 por consulta, 2,2 s entre consultas). A busca REST não traz apoio: ele fica com o valor antigo.
R5. `--rest` usa só a busca REST e não atualiza contribuidores nem apoio.
R6. Contribuidores: `GET /repos/<repo>/contributors?per_page=1&anon=1`, lendo a última página do cabeçalho `link`. São 5 chamadas em paralelo.
R7. Resposta 403, 429 ou 5xx: espera `retry-after` (ou 2 s vezes a tentativa) e tenta até 4 vezes.
R8. Repositório não encontrado: mantém os dados antigos e entra no relatório "Não encontrados".
R9. Campo que não veio ou veio nulo mantém o valor antigo.
R10. `arquivado` só é gravado quando é verdadeiro.
R11. O relatório no log mostra: os 8 maiores ganhos de estrelas na semana, os recém-arquivados (antes não eram), os renomeados e os não encontrados.
R12. `atualizadoEm` é a data do dia (AAAA-MM-DD).

**Action "Atualizar catálogo"**
R13. Gatilho: cron `17 9 * * 1` e "Run workflow". Só roda sozinha com `SA_AUTOMACAO=ligada`.
R14. Passos: `atualizar.mjs`, `seguranca.mjs`, `build.mjs`. Se `git diff` vê mudança em arquivo rastreado, faz commit de `data/estatisticas.json`, `data/seguranca.json` e `catalog/` e dá push na branch.
R15. Permissão: `contents: write`. Limite de 45 minutos. "Publicar o site" roda depois dela só se ela terminou com sucesso e `SA_AUTOMACAO=ligada`.
R16. Grupo de concorrência `catalogo`, sem cancelar a execução em curso. Roda com Node 24.

**Quando a busca falha**
R17. Se a busca REST também falha (status de erro depois das tentativas), o script para com erro e não grava `data/estatisticas.json`.
R18. Na busca REST, os dados ficam sob o nome do catálogo quando o nome devolvido é igual (sem caixa). Se vier outro nome, ficam sob o nome devolvido.
R19. Falha ao contar contribuidores de um repositório (erro HTTP ou exceção) mantém o valor antigo, sem aviso no log.

## Arquivos

- `scripts/atualizar.mjs:44` — `viaGraphQL`; `:80` — `viaBusca`; `:107` — `contarContribuidores`
- `scripts/atualizar.mjs:133` — plano B pela busca REST
- `scripts/atualizar.mjs:141` — junção com os dados antigos e relatório
- `.github/workflows/atualizar-catalogo.yml` — Action
- `.github/workflows/publicar-site.yml:33` — condição para publicar depois da Action

## Testes

- Sem teste. O formato do resultado é conferido por `scripts/validar.mjs:177` (todo repositório precisa de estatística).

## Falhas conhecidas

- Repositório renomeado ou arquivado só aparece no log da Action. Não vira issue, achado nem selo (`scripts/atualizar.mjs:173-174`).
- Repositório transferido para outro dono com o mesmo nome não é detectado: o script não guarda o id numérico do repositório.
- O robô faz push direto na branch do produto, sem pull request.
- Na branch `v3` de hoje a trava `SA_AUTOMACAO` não existe: a Action roda toda segunda mesmo sem a variável.
- Na busca REST, repositório renomeado fica sob o nome novo e o nome do catálogo cai em "Não encontrados", não em "Renomeados" (`scripts/atualizar.mjs:89`).
- Repositório novo e não encontrado grava `{}`. `scripts/validar.mjs:177` aceita, porque só confere se a chave existe (`scripts/atualizar.mjs:144-148`).
- Valor que o GitHub passou a dar como nulo (licença removida, linguagem nula) não apaga o antigo: nulo é tratado como "não veio" (`scripts/atualizar.mjs:67-72`, `:159-163`).
- Arquivo novo e não rastreado em `catalog/` sozinho não gera commit, porque `git diff --quiet` não o vê (`.github/workflows/atualizar-catalogo.yml:39`).
