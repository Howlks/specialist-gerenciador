# Curadoria e descoberta

> Estado: pronto · Área: operação

## O que faz

Define o que o código faz com os itens da curadoria e como ela acha candidatos. Toda quinta, a Action "Descobrir projetos" abre uma issue com projetos populares que ainda não estão no catálogo. Nada entra sozinho: uma pessoa decide, seguindo o guia `docs/CURADORIA.md`.

## Regras

**Vitrine** (o que o código aplica)
R3. Projeto arquivado ganha o achado `arquivado` (risco). Sem estar arquivado, projeto sem push há mais de um ano ganha `parado` (atenção). Os dois nunca vêm juntos.
R4. Item ou pack com `avancado: 1` precisa do texto `risco`, de 20 a 500 letras, em português e em inglês. `risco` ou `rede` sem `avancado` é erro. Quem marca o uso avançado é a curadoria.
R5. Apoio não entra na ordem nem no selo. Só o filtro opcional "Só projetos que aceitam apoio" o usa, e só quando a pessoa o liga.
R6. O limite é `curadoria.limiteEstrelas` de `data/config.json` (500 se faltar). Abaixo dele, o item fica escondido por padrão no site (até ligar "novos") e no terminal (até `--todos`; `mod` nunca se esconde). Oficial também se esconde.

**Descoberta** (`scripts/descobrir.mjs`, ou `npm run descobrir`)
R7. Faz 8 buscas na API do GitHub, cada uma com piso de estrelas: Claude Code (500), plugins (300), skills (300), skills de agentes (500), conectores MCP (1000), novidades com "claude" no nome ou na descrição (1000), voz (2000) e vídeo (2000).
R8. Cada busca pede repositórios com push nos últimos 60 dias (ou criados nos últimos 120, na de novidades), ordenados por estrelas, só os 30 primeiros.
R9. Descarta fork, arquivado, o que já está em `data/catalogo.json`, o que está em `data/ignorados.json` e repetidos entre buscas.
R10. Mostra até 8 por tema, com estrelas, licença, data e descrição (até 140 caracteres), como lista de caixas.
R11. Sem candidato novo, o script sai com 0 e sem texto: a Action não abre issue.
R12. Espera 2,2 s entre buscas. Busca com erro é registrada no log e pulada. O token (`GITHUB_TOKEN` ou `GH_TOKEN`) é opcional: sem ele, a busca vai sem autenticação.

**Action "Descobrir projetos"**
R13. Gatilho: cron `41 10 * * 4` e "Run workflow". Só roda sozinha com `SA_AUTOMACAO=ligada`. Usa Node 24.
R14. Cria o rótulo `curadoria` e abre a issue "Candidatos da semana (dd/mm/aaaa)".
R15. Permissões: `contents: read`, `issues: write`. Limite de 10 minutos.

**Depois de decidir**
R16. Entra: adicionar em `data/catalogo.json`, rodar `npm run atualizar` (com token) e `npm test`.
R17. Não serve: pôr `dono/projeto` em `data/ignorados.json`.

**Risco, sugestão e novos**
R18. Item com nível efetivo `risco` (arquivado, por exemplo) ganha `avancado: 1` e o aviso de risco no catálogo público, e sai dos packs comuns. A revisão da curadoria vale por cima.
R19. Qualquer pessoa sugere um projeto pela issue "Sugerir um projeto", que já vem com o rótulo `curadoria`.
R20. Item com menos estrelas que o limite ganha o achado `novo` (atenção), menos o oficial.
R21. Os packs nunca escondem item novo. O gerenciador também não: mostra todos, com a etiqueta de novo.

## Arquivos

- `scripts/descobrir.mjs:27` — buscas; `:59` — filtro de candidatos
- `scripts/seguranca-regras.mjs:123` — achados `arquivado`, `parado` e `novo`
- `scripts/catalogo-publico.mjs:29` — risco vira uso avançado; `:57` — sai dos packs
- `scripts/validar.mjs:33` — regra do uso avançado
- `packages/core/src/filtros.ts:449` — novos escondidos e filtro de apoio no site
- `packages/cli/src/commands/catalogo.ts:41` — novos escondidos no terminal
- `.github/workflows/descobrir-projetos.yml` — Action
- `.github/ISSUE_TEMPLATE/sugerir-projeto.yml` — sugestão por issue
- `data/ignorados.json` — lista de recusados (hoje vazia)

## Testes

- `tests/test-seguranca.mjs:104` — item em risco ganha uso avançado e sai do pack; a revisão vale por cima (R18)
- `tests/test-seguranca.mjs:126` — achados `novo`, `parado` e `arquivado` (R3, R20)
- `packages/core/test/filtros.test.ts:114` — filtro de apoio e novos escondidos por padrão (R5, R6)
- Sem teste: a descoberta, a Action e `validarAvancado` (R4).

## Falhas conhecidas

- `scripts/descobrir.mjs:29-30` busca plugins e skills a partir de 300 estrelas, e o comentário em `:26` diz que segue a vitrine (500+). Candidatos abaixo de 500 chegam na issue.
- `scripts/descobrir.mjs:62` marca como visto todo novo de um tema, também os que passam do corte de 8 (`:65`). Esses somem dos temas seguintes e nunca aparecem.
- Se todas as buscas falharem (limite da API ou token), o script sai com 0 e sem issue (`scripts/descobrir.mjs:56-58` e `:69`). A falha fica só no log, igual a "sem candidato".
- Não há checagem contra issue já aberta (`.github/workflows/descobrir-projetos.yml:39`): candidato sem decisão volta toda semana numa issue nova.
- Pack comum em que todos os itens viram risco fica como está: `scripts/catalogo-publico.mjs:61` só tira quando sobra pelo menos um.
- O candidato chega sem nenhuma checagem de segurança: a leitura do README e da instalação é toda manual.
- O gerenciador não esconde item novo (`apps/gerenciador/src/interface/src/features/discover/DiscoverScreen.tsx:111-124` não passa o limite), ao contrário do site e do terminal.
- A entrada com 500 estrelas e a exceção dos mods (`docs/CURADORIA.md:5-6`) só existem no guia. Nenhum código as confere.
