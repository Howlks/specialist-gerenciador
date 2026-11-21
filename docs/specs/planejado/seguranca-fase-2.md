# Segurança, fase 2

> Estado: planejado · Área: operação, núcleo e gerenciador

## O que faz

Fecha a distância entre "o que foi analisado" e "o que é instalado", e avisa quem já tem um item que virou risco. A fase 1 está em `operacao/seguranca-do-catalogo.md`.

## Regras

**Instalar o que foi analisado**

R1. A varredura guarda o commit inteiro (40 hex) e o sha256 da lista de arquivos lidos. O catálogo público leva os dois.
R2. O plano de `repo` e `skilldir` busca esse commit (`git fetch --depth 1 origin <sha>` e `checkout`), não o HEAD. Plugin do Claude Code entra pelo marketplace gerado com `sha` (veja `instalar-pela-web.md`).
R3. Atualizar um item é ir para o commit analisado mais novo. Commit novo ainda não analisado não é oferecido.
R4. `npx` e `uvx` nos comandos do catálogo passam a ter versão fixada. A validação recusa comando novo sem versão.
R5. O catálogo baixado com `--atualizar` é conferido pelo sha256 publicado em `/app.json`.

**Reputação**

R6. `atualizar.mjs` guarda o id numérico do repositório e o dono. Se o dono muda com o mesmo nome, ou o id muda, o item ganha o achado `dono-mudou` (atenção) e fica no commit antigo até a curadoria revisar.
R7. A nota da OpenSSF Scorecard entra como dado do item (`seg.scorecard`), pela API pública, quando o repositório tem nota. Nota abaixo de 4 é achado `info`.
R8. Nome de pacote a uma letra de distância de um pacote muito baixado, e que não é do mesmo dono, é achado `nome-parecido` (atenção).

**Segunda opinião**

R9. No pull request que adiciona item, dois leitores abertos rodam sem chave e sem modelo: Cisco skill-scanner e NVIDIA SkillSpector (`--no-llm`). Achado alto de qualquer um vira `atencao` com o nome do leitor.
R10. Item novo de fora da lista de donos conhecidos só entra com revisão humana registrada em `data/seguranca-revisao.json`.

**Depois de instalado**

R11. O gerenciador compara o que está instalado com o selo do catálogo a cada verificação. Item que virou `risco` aparece no topo de Instalados, com "Desligar" e "Remover", e gera notificação.
R12. O agente guarda no log quem pediu cada instalação, atualização e remoção (janela, link, terminal ou conector).

**O que a pessoa vê**

R13. Cinco níveis no selo: Bloqueado, Risco, Não analisado, Analisado, Analisado e fixado. "Fixado" exige R1 a R3.
R14. Cada item tem um relatório público em `/seguranca/<id>`: commit, data, achados por camada e o que não foi conferido.
R15. O site nunca escreve "seguro". Escreve "analisado em <data>, no commit <sha>".

## Arquivos

- `scripts/seguranca.mjs`, `scripts/seguranca-regras.mjs`, `scripts/atualizar.mjs`, `scripts/validar.mjs`
- `packages/core/src/plan.ts` — passos de `repo` e `skilldir`
- `apps/gerenciador/src/agente/status.ts`, `ops.ts` — atualização e aviso
- `apps/web/src/features/seguranca/` — selo e relatório

## Testes

A escrever com cada regra. R2 e R3 pedem teste de instalação de verdade em `testar-instalacao.yml`.

## Falhas conhecidas

- R2 muda o jeito de atualizar (`git pull --ff-only` não vale em commit solto): a atualização vira nova busca do commit.
- Leitura por padrões continua sem pegar instrução maliciosa em linguagem natural. Revisão por modelo custa dinheiro por item e fica fora desta fase.
