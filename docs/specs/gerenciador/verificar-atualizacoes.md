# Verificar atualizações e situação

> Estado: pronto · Área: gerenciador

## O que faz

Confere se cada coisa instalada está em dia, tem atualização, foi descontinuada ou está parada. O resultado aparece como a situação de cada linha em Instalados.

## Regras

R1. Situações: `atualizado`, `atualizar`, `descontinuado`, `parado`, `desconhecido`.
R2. Plugins, menos os dos marketplaces `builtin` e `skills-dir`: atualiza cada marketplace desses plugins, um por vez (`claude plugin marketplace update <marketplace>`, 3 min cada), e compara a versão instalada com a do `marketplace.json` local. Sem versão dos dois lados, compara o commit (`source.sha`). Se a fonte do plugin no marketplace é um caminho e não traz versão, vale a do `plugin.json` dessa pasta. Se a atualização do marketplace do plugin falha, o plugin só sai `atualizar` (a cópia local já traz versão nova); senão fica `desconhecido` com o motivo `marketplace-failed`. Os plugins dos outros marketplaces seguem verificados. Sem o `claude`, todos ficam assim, com o motivo `no-claude`.
R3. Versões são comparadas número a número ("1.10.2" é maior que "1.9.9"). O que vem antes do primeiro número e o `+build` não contam ("v2.0" empata com "2.0.0") e a parte que falta conta 0. O que vem depois dos números é pré-versão quando começa com "-" ou com um marcador de pré-versão (`a`, `alpha`, `b`, `beta`, `c`, `rc`, `pre`, `preview`, `dev`, `canary`, `nightly`, `snapshot`) e fica antes da final ("1.0.0-beta", "1.0.0-rc.1" e "1.0.0rc1" são menores que "1.0.0"). Começando com `post`, `p`, `r` ou `rev` (mesmo depois de "-"), ou com outra coisa sem "-", é pós-versão e fica depois da final ("1.0.0.post1", "1.0.0_1" e "9.6p1" são maiores que "1.0.0" e "9.6"). Entre sufixos do mesmo tipo, parte a parte: número pelo valor, palavra pelo alfabeto, número antes de palavra ("beta" < "rc.1" < "rc.2" < "rc.10").
R4. Skills e pastas com commit e remoto: remoto do GitHub (https ou SSH) vira `https://github.com/<dono>/<repo>`; outro remoto só entra se for https. Roda `git ls-remote <url> HEAD`, 4 em paralelo, 25 s cada. Commit diferente vira `atualizar`. Sem o `git` fica `desconhecido` com o motivo `no-git`; sem resposta (rede, timeout, erro), com `git-failed`.
R5. Programas do npm: `npm outdated -g --json` (60 s). Com `latest` diferente de `current` vira `atualizar`; o resto vira `atualizado`. A saída só vale com código 0 ou 1 e um objeto JSON sem `error` (vazia, só com código 0). Senão, todo programa npm fica `desconhecido` com o motivo `no-npm` (sem o `npm`) ou `npm-failed` (morto, timeout, sem JSON).
R6. Conector "sempre atual" (`@latest` ou URL) vira `atualizado`.
R7. Pelo catálogo: projeto arquivado vira `descontinuado`; sem push há mais de 365 dias vira `parado`.
R8. O pior aviso ganha: descontinuado, depois atualizar, parado, atualizado, desconhecido.
R9. Sem nenhum sinal, a situação é `desconhecido`.
R10. Só uma verificação por vez. Um pedido durante outra devolve as situações atuais, sem verificar.
R11. Toda verificação grava `~/.specialist-agent/status.json`; se a gravação falha, segue sem aviso. A completa substitui todas as situações (itens que sumiram saem) e grava `lastCheck` em `app-settings.json`. A parcial (por alvos) mescla os resultados e não muda `lastCheck`.
R12. Automática ao ligar, se a última foi há mais de 6 horas, e a cada 6 horas. Só com o ajuste "verificação automática" ligado.
R13. Depois de instalar, atualizar ou voltar, reconfere só os alvos, sem atualizar os marketplaces.
R14. Ao ligar e depois uma vez por dia, o agente baixa de novo o catálogo e o feed do site.
R15. `SA_NO_NET` desliga a verificação automática e a leitura do catálogo e do feed.
R16. Durante a verificação, o botão fica desligado e mostra "Verificando d de n". O total conta todas as entradas, mas só plugins, git e npm avançam; no fim salta para o total. Fora dela, o botão diz "Verificar atualizações" e a dica dele mostra "verificado há X" (tempo relativo).
R17. Versão ignorada aparece como `atualizado` enquanto a última for a ignorada (veja `voltar-ignorar-novidades.md`).
R18. O botão (pedido `check`) faz a verificação completa sempre com os marketplaces atualizados, mesmo com `SA_NO_NET` ou a verificação automática desligada, e devolve o estado inteiro da janela.
R19. Cada situação guarda `checkedAt`, mostrado na gaveta do item. `lastCheck` também aparece em Ajustes, sob "verificação automática".
R20. Situação com motivo da verificação (`no-git`, `git-failed`, `no-npm`, `npm-failed`, `no-claude`, `marketplace-failed`) mostra, na dica da situação e na gaveta, o texto do motivo (`sd.why.<motivo>`, em português e inglês) no lugar do texto geral.

## Arquivos

- `apps/gerenciador/src/agente/status.ts:41` — comparação de versões (pré e pós-versão em `:19`)
- `apps/gerenciador/src/agente/status.ts:59` — situação de plugin e pelo catálogo (`:68`); `:106` — saída do `npm outdated`
- `apps/gerenciador/src/agente/status.ts:132` — verificação completa; marketplaces um por vez em `:147`
- `apps/gerenciador/src/agente/claude.ts:141` — versão mais nova no marketplace local; `:131` — `marketplaceEntry`; `:263` — atualizar um marketplace
- `apps/gerenciador/src/agente/controller.ts:117` — `checkUpdates`; relógios em `:257`
- `apps/gerenciador/src/agente/rpc.ts:108` — pedido `check` do botão
- `apps/gerenciador/src/interface/src/features/installed/InstalledScreen.tsx:26` — botão e progresso
- `apps/gerenciador/src/interface/src/features/drawer/EntryDetails.tsx:48` — `checkedAt` e o motivo na gaveta; `apps/gerenciador/src/interface/src/components/StatusPill.tsx:10` — texto do motivo (R20)

## Testes

- `apps/gerenciador/tests/agente/core.test.ts:183` — versões sem sufixo, commit, arquivado, parado, pior aviso e remoto SSH. Sem teste para `checkUpdates`, a gravação e a tela.
- `apps/gerenciador/tests/agente/status-e-versoes.test.ts` — pré e pós-versão (R3), marketplace que não se atualizou, inclusive um só entre dois (R2), `git` ausente ou sem resposta (R4), `npm` ausente ou morto (R5).
- `apps/gerenciador/tests/interface/status-motivo.test.ts` — texto de cada motivo nos dois idiomas (R20).

## Falhas conhecidas

- Repositório renomeado ou transferido não é percebido: o `ls-remote` segue o redirecionamento do GitHub.
- Cancelar uma tarefa mata o `git ls-remote` e o `npm outdated` de uma verificação em curso (veja `fila-de-tarefas.md`): as coisas deles ficam `desconhecido` com `git-failed` ou `npm-failed`. `apps/gerenciador/src/agente/jobs.ts:219`
