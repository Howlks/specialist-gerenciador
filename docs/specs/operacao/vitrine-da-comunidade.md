# Vitrine da comunidade

> Estado: parcial · Área: operação

## O que faz

Mostra no site os packs que a comunidade envia como issue do GitHub e a curadoria aprova. A Action "Vitrine da comunidade" lê as issues e grava `data/comunidade.json`. Hoje a vitrine está vazia.

## Regras

R1. Um pack entra pelo formulário "Enviar um pack", que põe o rótulo `pack`. A curadoria aprova com o rótulo `aprovado`.
R2. Só entram issues abertas com `pack` e `aprovado`. Pull request não entra.
R3. Os itens vêm do primeiro código `SA-`, `PLUG-` ou `PAC-` no texto da issue. Ids fora do catálogo são descartados.
R4. Pack sem item válido, sem título ou com link fora de `https://github.com/<dono>/<repo>/issues/<n>` fica fora.
R5. Título: sem caracteres de controle, sem o prefixo `pack:`, até 80 caracteres.
R6. Autor: login do GitHub válido e avatar só de `avatars.githubusercontent.com`. Fora disso, o campo sai vazio.
R7. Pack editado (texto ou título) depois do último `aprovado`, por quem não aprovou, fica fora até nova aprovação.
R8. Sem saber quando foi aprovado, o pack também fica fora.
R9. O histórico de edições vem da API GraphQL, que exige `GITHUB_TOKEN`. Sem token, o script falha com saída 1.
R10. Lê até 5 páginas de issues e as últimas 50 edições de cada uma.
R11. Saída: `{ versao: 1, packs: [{ numero, titulo, autor, url, criadoEm, itens }] }`, do número mais alto para o mais baixo.

**Action**
R12. Gatilhos: issue com rótulo `pack` que muda (rótulo, edição, fechar, reabrir), cron `23 8 * * *` e "Run workflow". Só roda sozinha com `SA_AUTOMACAO=ligada`.
R13. Edição de issue aprovada por quem não tem permissão de escrita: tira `aprovado`, põe `em-analise` e comenta em português e inglês.
R14. Os dados da issue entram no script por variável de ambiente, nunca colados no comando.
R15. Se `data/comunidade.json` mudou, faz commit e push. Depois, "Publicar o site" roda.
R16. Permissões: `contents: write`, `issues: write`. Limite de 10 minutos.

## Arquivos

- `scripts/comunidade.mjs:41` — `precisaRevisar`; `:49` — `montarComunidade`
- `.github/workflows/comunidade.yml` — Action
- `.github/ISSUE_TEMPLATE/pack.yml` — formulário
- `data/comunidade.json` — vitrine (hoje com 0 packs)
- `docs/COMUNIDADE.md` — como ligar Discussions, giscus e apoio

## Testes

- `apps/web/test/comunidade.test.ts` — montagem da vitrine e pack editado depois de aprovado

## Falhas conhecidas

- Depende de repositório público com issues: hoje o repositório é privado e a vitrine não recebe nada.
- O pack da comunidade não passa por checagem própria: vale o selo de cada item do catálogo.
- `config.comunidade.repositorio` e os quatro campos do giscus estão vazios: comentários e vitrine ficam escondidos no site.
- Na branch `v3` de hoje a trava `SA_AUTOMACAO` não existe: a Action roda todo dia.
