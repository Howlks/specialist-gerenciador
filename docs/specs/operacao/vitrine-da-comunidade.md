# Vitrine da comunidade

> Estado: parcial · Área: operação

## O que faz

Mostra no site os packs que a comunidade envia como issue do GitHub e a curadoria aprova. A Action "Vitrine da comunidade" lê as issues e grava `data/comunidade.json`. Hoje a vitrine está vazia. O que o site faz com o arquivo (nova conferência, até 4 packs na página inicial, todos em `/packs`, estado vazio e botão de enviar) está em [site/comunidade.md](../site/comunidade.md).

## Regras

R1. Um pack entra pelo formulário "Enviar um pack", que põe o rótulo `pack`. A curadoria aprova com o rótulo `aprovado`.
R2. Só entram issues abertas com `pack` e `aprovado`. Pull request não entra.
R3. Os itens vêm do primeiro código `SA-`, `PLUG-` ou `PAC-` no texto da issue, com o prefixo em maiúscula ou minúscula. Um id com formato inválido derruba o código inteiro. Ids fora do catálogo são descartados.
R4. Pack sem item válido, sem título ou com link fora de `https://github.com/<dono>/<repo>/issues/<n>` fica fora.
R5. Título: sem caracteres de controle, sem o prefixo `pack:`, até 80 caracteres.
R6. Autor: login do GitHub válido e avatar só de `avatars.githubusercontent.com`. Fora disso, o campo sai vazio.
R7. Pack editado (texto ou título) depois do último `aprovado`, por quem não aprovou, fica fora até nova aprovação.
R8. Sem saber quando foi aprovado, o pack também fica fora.
R9. O histórico de edições vem da API GraphQL, que exige `GITHUB_TOKEN`. Sem token, com HTTP de erro, com `errors` na resposta ou sem a lista de issues, o script sai com 1 e não grava `data/comunidade.json`.
R10. Lê até 5 páginas de 50 issues. De cada uma: os 20 primeiros rótulos, as últimas 50 edições do texto e os últimos 100 eventos de rótulo e de troca de título.
R11. Saída: `{ versao: 1, packs: [{ numero, titulo, autor, url, criadoEm, itens }] }`, do número mais alto para o mais baixo. `criadoEm` sai como `AAAA-MM-DD` (vazio se a data não tem esse formato) e `numero` inválido vira 0.
**Action**
R12. Gatilhos: issue com rótulo `pack` que muda (rótulo, edição, fechar, reabrir), cron `23 8 * * *` e "Run workflow". Tirar o rótulo `pack` não dispara, porque a issue já não o tem. Issue e cron só rodam com `SA_AUTOMACAO=ligada`. "Run workflow" roda sempre.
R13. Edição de issue aprovada por quem não tem permissão de escrita: tira `aprovado`, põe `em-analise` e comenta em português e inglês.
R14. Os dados da issue entram no script por variável de ambiente, nunca colados no comando.
R15. Se `data/comunidade.json` mudou, faz commit e push como `github-actions[bot]`. Sem mudança, não faz commit.
R16. Permissões: `contents: write`, `issues: write`. Limite de 10 minutos. Grupo de concorrência `comunidade`, sem cancelar a execução em curso.
R17. O repositório lido vem de `comunidade.repositorio` em `data/config.json`, como `dono/repo` ou endereço do GitHub. Vazio ou inválido, usa `Howlks/specialist-gerenciador`.
R18. "Publicar o site" não roda pelo push da Vitrine. Roda pelo fim da Vitrine com sucesso, só com `SA_AUTOMACAO=ligada`, mesmo que a Vitrine tenha rodado por "Run workflow" e mesmo sem mudança no arquivo.
R19. A cada execução, a Action cria ou força os rótulos `pack` e `aprovado`, com cor e descrição fixas.

## Arquivos

- `scripts/comunidade.mjs:18` — `repositorio`; `:41` — `precisaRevisar`; `:49` — `montarComunidade`; `:110` — `buscarIssues`
- `packages/core/src/codes.ts:30` — `decodeCode`, leitura do código
- `.github/workflows/comunidade.yml` — Action
- `.github/workflows/publicar-site.yml:13` — publicação depois da Vitrine
- `.github/ISSUE_TEMPLATE/pack.yml` — formulário
- `data/comunidade.json` — vitrine (hoje com 0 packs)
- `docs/COMUNIDADE.md` — como ligar Discussions, giscus e apoio

## Testes

- `apps/web/test/comunidade.test.ts` — montagem da vitrine, repositório do config, pack editado depois de aprovado, leitura da API GraphQL, paginação e erros
- Sem teste da Action nem do disparo de "Publicar o site".

## Falhas conhecidas

- Depende de repositório público com issues: hoje o repositório é privado e a vitrine não recebe nada.
- O pack da comunidade não passa por checagem própria: vale o selo de cada item do catálogo.
- Os quatro campos do giscus estão vazios (`data/config.json:42-47`): os comentários ficam escondidos (`apps/web/src/lib/config.ts:75`). A vitrine aparece, porque `comunidade.repositorio` vazio cai no repositório padrão (`scripts/comunidade.mjs:18-22`).
- Nas branches `v3` e `origin/v3`, `.github/workflows/comunidade.yml:22` não tem a trava `SA_AUTOMACAO`: a Action roda todo dia. Na branch `docs/spec-gaps` a trava existe (`.github/workflows/comunidade.yml:26`).
- Com `SA_AUTOMACAO` desligada, "Run workflow" grava o commit da vitrine, mas o site não é publicado (`.github/workflows/publicar-site.yml:33`). Com ela ligada, o site é publicado depois de toda execução com sucesso, mesmo sem mudança.
- Tirar o rótulo `pack` não dispara a Action (`.github/workflows/comunidade.yml:26`): o pack só sai da vitrine na próxima execução.
- Issue com `pack` depois do 20º rótulo some da vitrine (`scripts/comunidade.mjs:73`). Aprovação mais antiga que os últimos 100 eventos de rótulo e título se perde e o pack fica fora (`scripts/comunidade.mjs:75`).
