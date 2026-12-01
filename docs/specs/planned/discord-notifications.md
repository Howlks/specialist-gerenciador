# Avisos no Discord

> Estado: planejado · Área: operação

## O que faz

Quando um pack da comunidade é aprovado, uma versão sai ou um boletim é publicado, uma mensagem vai para um canal do Discord por webhook. É só aviso: nada é lido do Discord.

## Regras

R1. O endereço do webhook fica no segredo `SA_DISCORD_WEBHOOK`. Sem o segredo, o passo é pulado sem erro. O endereço nunca aparece no log nem em mensagem de erro.
R2. Pack aprovado: depois de "Vitrine da comunidade" gravar um pack novo em `data/comunidade.json`, a mensagem leva o login do autor e o link da issue.
R3. Versão nova: no fim de "Lançar versão", a mensagem leva o número e o link da Release.
R4. Boletim publicado: no push que muda `publicado` para `true` num arquivo de `data/boletim/`, a mensagem leva o título e o link da página (`planned/weekly-newsletter.md` R9).
R5. A mensagem é montada só com texto fixo do projeto, números, logins e links https do site ou do GitHub. Título de issue, corpo de issue e nome dado por quem enviou não entram.
R6. `allowed_mentions` vai vazio: a mensagem não marca pessoa nem cargo, mesmo que o login traga `@`.
R7. Cada aviso sai uma vez: rodar a Action de novo sem dado novo não manda outra mensagem.
R8. Falha do Discord (rede, 4xx ou 5xx) não falha a Action: vira um aviso no log, sem o endereço.
R9. Só manda com `SA_AUTOMACAO=ligada`. "Run workflow" à mão também manda.

## Arquivos

- `scripts/avisar.mjs` (novo) — monta e manda a mensagem; `f` trocável para o teste (R1, R5 a R8)
- `.github/workflows/comunidade.yml` — passo depois de gravar (R2)
- `.github/workflows/lancar-versao.yml` — passo no fim do job `lancar` (R3)
- `.github/workflows/boletim.yml` (de `planned/weekly-newsletter.md`) ou `publicar-site.yml` — passo do boletim (R4)
- `scripts/comunidade.mjs:49` — `montarComunidade`, de onde sai o pack novo (R2, R7)
- `docs/specs/operations/gates-and-secrets.md` — o segredo novo entra na lista de R6 a R8

## Testes

- `tests/test-avisar.mjs` (novo), com `fetch` falso — sem segredo não chama a rede; as três mensagens; texto de issue fora da mensagem; `allowed_mentions` vazio; falha do Discord sem erro e sem o endereço no log; sem dado novo, nenhuma chamada (R1 a R8).
- Os passos nas Actions (R2 a R4, R9) não têm teste.

## Falhas conhecidas

- Hoje nada avisa a comunidade: pack aprovado e versão nova só aparecem no site e no GitHub.
- "Vitrine da comunidade" roda todo dia e a cada issue (`.github/workflows/comunidade.yml:10`): sem a conta de R7, um pack aprovado seria avisado a cada rodada.
- Quem tem escrita no repositório consegue ler o segredo mudando o workflow (`operations/gates-and-secrets.md`, "Falhas conhecidas").
- Fora desta spec: comandos do bot; resumo semanal; aviso por e-mail.
