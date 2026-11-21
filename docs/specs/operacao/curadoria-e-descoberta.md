# Curadoria e descoberta

> Estado: pronto · Área: operação

## O que faz

Define o que entra no catálogo e como a curadoria acha candidatos. Toda quinta, a Action "Descobrir projetos" abre uma issue com projetos populares que ainda não estão no catálogo. Nada entra sozinho: uma pessoa decide.

## Regras

**Regras da vitrine** (decisão humana; o guia é `docs/CURADORIA.md`)
R1. Entra projeto com 500 estrelas ou mais e instalação conferida no README.
R2. Mods do Claude Code podem entrar antes, com o aviso de projeto novo.
R3. Projeto parado há mais de um ano ganha o achado `parado`. Projeto arquivado ganha `arquivado` (risco).
R4. Projeto de uso duplo (engenharia reversa, análise de malware, teste de segurança, mods de jogos) entra como uso avançado, com aviso de risco.
R5. Apoio e link de afiliado nunca mudam ordem, selo nem filtro.
R6. Item com menos de `limiteEstrelas` fica escondido por padrão no site, no gerenciador e no terminal (menos os `mod` no terminal).

**Descoberta** (`scripts/descobrir.mjs`)
R7. Faz 8 buscas na API do GitHub, por tópico e estrelas: Claude Code, plugins, skills, skills de agentes, conectores MCP, novidades com "claude" no nome, voz e vídeo.
R8. Cada busca pede repositórios com push nos últimos 60 dias (ou criados nos últimos 120, na de novidades).
R9. Descarta fork, arquivado, o que já está no catálogo, o que está em `data/ignorados.json` e repetidos entre buscas.
R10. Mostra até 8 por tema, com estrelas, licença, data e descrição (até 140 caracteres), como lista de caixas.
R11. Sem candidato novo, o script sai com 0 e sem texto: a Action não abre issue.
R12. Espera 2,2 s entre buscas. Busca com erro é registrada no log e pulada.

**Action "Descobrir projetos"**
R13. Gatilho: cron `41 10 * * 4` e "Run workflow". Só roda sozinha com `SA_AUTOMACAO=ligada`.
R14. Cria o rótulo `curadoria` e abre a issue "Candidatos da semana (dd/mm/aaaa)".
R15. Permissões: `contents: read`, `issues: write`. Limite de 10 minutos.

**Depois de decidir**
R16. Entra: adicionar em `data/catalogo.json`, rodar `npm run atualizar` (com token) e `npm test`.
R17. Não serve: pôr `dono/projeto` em `data/ignorados.json`.

## Arquivos

- `scripts/descobrir.mjs:27` — buscas; `:59` — filtro de candidatos
- `data/ignorados.json` — lista de recusados (hoje vazia)
- `.github/workflows/descobrir-projetos.yml` — Action
- `.github/ISSUE_TEMPLATE/sugerir-projeto.yml` — sugestão por issue
- `docs/CURADORIA.md` — guia da curadoria

## Testes

- Sem teste.

## Falhas conhecidas

- `docs/CURADORIA.md:7` diz que projeto arquivado "sai dos packs". Não há código que tire: é passo manual, e nada avisa além do log da Action de segunda.
- O candidato chega sem nenhuma checagem de segurança: a leitura do README e da instalação é toda manual.
- R1 a R5 não são conferidas por código. Só o limite de estrelas vira achado (`novo`).
