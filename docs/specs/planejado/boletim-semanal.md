# Boletim semanal

> Estado: planejado · Área: operação e site

## O que faz

Toda sexta uma Action monta o rascunho do boletim com o que mudou nos dados da semana e abre um pull request. Uma pessoa revisa, completa e junta. O site publica em `/boletim` e num feed. Nenhum texto sai sem revisão.

## Regras

R1. `node scripts/boletim.mjs` compara `data/catalogo.json`, `data/estatisticas.json`, `data/seguranca.json` e `data/seguranca-revisao.json` de hoje com os do commit de 7 dias antes, lidos por `git show`. Escreve `data/boletim/<semana>.md`, com `semana` no formato `AAAA-Www`.
R2. O arquivo começa com um cabeçalho (`semana`, `titulo`, `tituloEn`, `publicado: false`) e tem três seções fixas, nesta ordem: Segurança, O que mudou, Em alta.
R3. Segurança: os itens cujo selo efetivo mudou, com o de antes e o de agora, e os achados novos de nível `atencao` ou `risco`, por item, com o id do achado. Nunca `trecho` nem `linha`. Cada item citado leva o link da ficha dele no site. Sem mudança, a seção diz que não houve.
R4. O que mudou: itens e packs que entraram ou saíram do catálogo, e os repositórios recém-arquivados, renomeados e não encontrados, pela mesma conta do relatório de `operacao/atualizacao-de-estatisticas.md` R11.
R5. Em alta: os 8 maiores ganhos de estrelas da semana, com a diferença.
R6. O rascunho é texto de modelo fixo: sem IA e sem rede além do `git`. Sem commit de 7 dias antes no histórico, o script sai com erro e não escreve.
R7. Rodar de novo na mesma semana reescreve só as três seções geradas; o cabeçalho e o que a pessoa escreveu fora delas ficam.
R8. Action "Boletim": agenda às sextas e "Run workflow". Só roda sozinha com `SA_AUTOMACAO=ligada`. Permissões `contents: write` e `pull-requests: write`. Abre um pull request da branch `boletim/<semana>` e nunca faz push na branch do produto. Pull request aberto da mesma semana é atualizado, não repetido.
R9. O site só publica boletim com `publicado: true`. `/boletim` lista do mais novo ao mais antigo; `/boletim/<semana>` mostra um; `/boletim.xml` é o feed, com os 20 mais novos.
R10. O corpo aceita só títulos, parágrafos, listas, links https e código em linha. HTML no arquivo aparece como texto.
R11. O build para quando: `publicado: true` com `titulo` vazio; a seção Segurança cita um id que não está no catálogo; `semana` do cabeçalho difere do nome do arquivo.
R12. `nav.boletim` entra no cabeçalho do site e as páginas entram no sitemap. Os textos de tela existem em português e inglês; o corpo sai no idioma em que foi escrito.

## Arquivos

- `scripts/boletim.mjs` (novo) — comparação, modelo e reescrita das seções (R1 a R7)
- `.github/workflows/boletim.yml` (novo) — Action e pull request (R8)
- `data/boletim/` (novo) — um arquivo por semana
- `scripts/atualizar.mjs:141` — relatório de estrelas, arquivados e renomeados, hoje só no log (R4, R5)
- `scripts/catalogo-publico.mjs` — `nivelEfetivo`, para o selo de antes e de agora (R3)
- `apps/web/src/app/(site)/boletim/page.tsx`, `[semana]/page.tsx` e `apps/web/src/app/boletim.xml/route.ts` (novos) — páginas e feed (R9, R10)
- `apps/web/src/features/layout/Cabecalho.tsx:17` e `apps/web/src/features/arquivos/publicos.ts:22` — menu e sitemap (R12)
- `scripts/dados.mjs:37` — conferência de R11 no build

## Testes

- `tests/test-boletim.mjs` (novo), com dois conjuntos de dados falsos — selo que mudou; achado novo sem `trecho`; item e pack que entraram e saíram; 8 maiores ganhos; seção sem mudança; reescrita que guarda o texto da pessoa; erro sem o commit antigo (R1 a R7).
- `apps/web/test/boletim.test.tsx` (novo) — só `publicado: true` aparece; ordem; feed com 20; HTML mostrado como texto (R9, R10).
- `apps/web/test/dados.test.ts` — os três erros de R11. `apps/web/test/legal.test.ts:89` — sitemap (R12).
- A Action (R8) não tem teste.

## Falhas conhecidas

- Hoje o relatório semanal de estrelas, arquivados e renomeados só sai no log da Action (`scripts/atualizar.mjs:173-174`).
- Nenhuma Action do projeto abre pull request: as que gravam fazem push direto na branch (`operacao/atualizacao-de-estatisticas.md`, "Falhas conhecidas").
- O checkout das Actions é raso: a "Boletim" precisa do histórico de pelo menos 8 dias.
- Fora desta spec: envio por e-mail; aviso no Discord (`planejado/avisos-no-discord.md`); relatório por trimestre (`planejado/relatorio-do-ecossistema.md`).
