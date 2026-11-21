# Atualização de estatísticas

> Estado: pronto · Área: operação

## O que faz

`node scripts/atualizar.mjs` busca no GitHub os números de cada repositório do catálogo e grava `data/estatisticas.json`. A Action "Atualizar catálogo" roda isso toda segunda, junto com a varredura de segurança.

## Regras

R1. Lê os repositórios de `data/catalogo.json`, sem repetir.
R2. Usa `GITHUB_TOKEN` ou `GH_TOKEN`. Sem token, as chamadas saem sem autenticação.
R3. Caminho normal: GraphQL, 25 repositórios por consulta. Campos: estrelas, arquivado, último push, criação, licença SPDX, links de apoio, tamanho em disco e linguagem principal.
R4. Se o GraphQL falha, tenta a busca REST, com 2,2 s entre consultas.
R5. `--rest` usa só a busca REST e não atualiza contribuidores nem apoio.
R6. Contribuidores: `GET /repos/<repo>/contributors?per_page=1&anon=1`, lendo a última página do cabeçalho `link`. São 5 chamadas em paralelo.
R7. Resposta 403, 429 ou 5xx: espera `retry-after` (ou 2 s vezes a tentativa) e tenta até 4 vezes.
R8. Repositório não encontrado: mantém os dados antigos e entra no relatório "Não encontrados".
R9. Campo que não veio mantém o valor antigo.
R10. `arquivado` só é gravado quando é verdadeiro.
R11. O relatório no log mostra: mais estrelas na semana, arquivados, renomeados e não encontrados.
R12. `atualizadoEm` é a data do dia (AAAA-MM-DD).

**Action "Atualizar catálogo"**
R13. Gatilho: cron `17 9 * * 1` e "Run workflow". Só roda sozinha com `SA_AUTOMACAO=ligada`.
R14. Passos: `atualizar.mjs`, `seguranca.mjs`, `build.mjs`. Se algo mudou, faz commit de `data/estatisticas.json`, `data/seguranca.json` e `catalog/` e dá push na branch.
R15. Permissão: `contents: write`. Limite de 45 minutos. Depois dela, "Publicar o site" roda.

## Arquivos

- `scripts/atualizar.mjs:44` — `viaGraphQL`; `:107` — `contarContribuidores`
- `scripts/atualizar.mjs:141` — junção com os dados antigos e relatório
- `.github/workflows/atualizar-catalogo.yml` — Action

## Testes

- Sem teste. O formato do resultado é conferido por `scripts/validar.mjs` (todo repositório precisa de estatística).

## Falhas conhecidas

- Repositório renomeado ou arquivado só aparece no log da Action. Não vira issue, achado nem selo (`scripts/atualizar.mjs:174`).
- Repositório transferido para outro dono com o mesmo nome não é detectado: o script não guarda o id numérico do repositório.
- O robô faz push direto na branch do produto, sem pull request.
- Na branch `v3` de hoje a trava `SA_AUTOMACAO` não existe: a Action roda toda segunda mesmo sem a variável.
