# Relatório do ecossistema

> Estado: planejado · Área: operação e site

## O que faz

A cada trimestre, um relatório público resume o que a leitura de segurança do catálogo achou: quantos itens foram lidos, quantos têm achado e de que tipo. Ele sai dos dados que o projeto já guarda e passa pela revisão de uma pessoa antes de ir para o site.

## Regras

R1. `node scripts/relatorio.mjs --trimestre AAAA-Tn` lê `data/catalogo.json`, `data/seguranca.json` e `data/seguranca-revisao.json` e escreve `data/relatorios/AAAA-Tn.json`.
R2. O arquivo traz: itens no catálogo; itens lidos, por tipo; itens por selo efetivo; achados por id e nível; pacotes conferidos e pacotes marcados, por tipo de achado; data dos dados (`atualizadoEm`) e `VERSAO_REGRAS`.
R3. A partir do segundo relatório, traz também quantos itens mudaram de selo desde o anterior, por direção (melhorou, piorou).
R4. O relatório conta, não acusa. Achado de nível `atencao` entra só na soma, sem nome de item. Item com selo efetivo `risco` é citado pelo id, com o link da ficha. Nunca `trecho` nem `linha`.
R5. O arquivo nasce com `publicado: false` e os campos `resumo` e `resumoEn` vazios, que uma pessoa escreve. O site só mostra com `publicado: true`; o build para com `publicado: true` e `resumo` vazio.
R6. Gerar de novo o mesmo trimestre refaz os números e mantém `publicado`, `resumo` e `resumoEn`.
R7. `/relatorio` lista os publicados, do mais novo ao mais antigo. `/relatorio/<trimestre>` mostra um, com os números, a data dos dados e o aviso fixo de que leitura por padrões não pega ataque bem escrito (`operacao/seguranca-do-catalogo.md`).
R8. A página diz quais tipos a leitura cobre e quais ficam de fora, com a contagem de cada um, para o número de "itens lidos" não passar por "todos os itens".
R9. Os textos não usam "seguro", "segura", "safe" nem "secure" e existem em português e inglês.
R10. Sem Action própria: roda à mão, ou na "Boletim" da primeira semana do trimestre, que põe o arquivo no mesmo pull request (`planejado/boletim-semanal.md` R8).

## Arquivos

- `scripts/relatorio.mjs` (novo) — somas e reescrita que guarda os campos da pessoa (R1 a R6)
- `data/relatorios/` (novo) — um arquivo por trimestre
- `scripts/seguranca-regras.mjs` — `VERSAO_REGRAS` e os ids dos achados (R2)
- `scripts/catalogo-publico.mjs` — `nivelEfetivo` (R2, R4)
- `apps/web/src/app/(site)/relatorio/page.tsx` e `[trimestre]/page.tsx` (novos) — páginas (R7, R8)
- `apps/web/src/lib/i18n/textos/seguranca.ts` — nome de cada achado, já traduzido (R7)
- `scripts/dados.mjs:37` — conferência de R5 no build

## Testes

- `tests/test-relatorio.mjs` (novo), com dados falsos — somas por tipo, por selo e por achado; revisão manual que vale por cima do robô; `atencao` sem nome de item; `risco` com id; mudança de selo entre dois trimestres; reescrita que guarda `resumo` (R1 a R6).
- `apps/web/test/relatorio.test.tsx` (novo) — só publicado aparece; aviso fixo; tipos cobertos e de fora; textos sem as palavras de R9 (R7 a R9).
- `apps/web/test/dados.test.ts` — `publicado: true` com `resumo` vazio para o build (R5).

## Falhas conhecidas

- `data/seguranca.json` guarda só o estado de hoje: não há histórico por trimestre. O primeiro relatório não tem com o que comparar (R3).
- A leitura diária cobre `plugin`, `mod`, `skill` e `mcp` (`operacao/seguranca-do-catalogo.md` R4): programa, biblioteca e ferramenta de terminal entram só pelos achados de pacote, até `planejado/varredura-de-todo-item.md`.
- Mudar uma regra sobe `VERSAO_REGRAS` e muda os números sem que os itens tenham mudado: dois relatórios com versões diferentes não se comparam direto.
- Fora desta spec: relatório da máquina da pessoa (`planejado/relatorio-de-seguranca.md`); gráficos.
