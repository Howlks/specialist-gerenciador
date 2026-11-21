# Verificar atualizações e situação

> Estado: pronto · Área: gerenciador

## O que faz

Confere se cada coisa instalada está em dia, tem atualização, foi descontinuada ou está parada. O resultado aparece como a situação de cada linha em Instalados.

## Regras

R1. Situações: `atualizado`, `atualizar`, `descontinuado`, `parado`, `desconhecido`.
R2. Plugins: atualiza os marketplaces (`claude plugin marketplace update`, 5 min) e compara a versão instalada com a do marketplace. Sem versão dos dois lados, compara o commit (`source.sha`).
R3. Versões são comparadas número a número ("1.10.2" é maior que "1.9.9"); sufixos como "-beta" são ignorados.
R4. Skills e pastas com commit e remoto https: `git ls-remote <url> HEAD`, 4 em paralelo, 25 s cada. Commit diferente vira `atualizar`.
R5. Programas do npm: `npm outdated -g --json` (60 s).
R6. Conector "sempre atual" (`@latest` ou URL) vira `atualizado`.
R7. Pelo catálogo: projeto arquivado vira `descontinuado`; sem push há mais de 365 dias vira `parado`.
R8. O pior aviso ganha: descontinuado, depois atualizar, parado, atualizado, desconhecido.
R9. Sem nenhum sinal, a situação é `desconhecido`.
R10. Só uma verificação por vez. Um pedido durante outra devolve o resultado anterior.
R11. A verificação completa grava `~/.specialist-agent/status.json` e `lastCheck` em `app-settings.json`. A verificação parcial (por alvos) só mescla os resultados.
R12. Automática ao ligar, se a última foi há mais de 6 horas, e a cada 6 horas. Só com o ajuste "verificação automática" ligado.
R13. Depois de instalar, atualizar ou voltar, reconfere só os alvos, sem atualizar os marketplaces.
R14. Uma vez por dia, o agente baixa de novo o catálogo e o feed do site.
R15. `SA_NO_NET` desliga a verificação automática e a leitura do catálogo e do feed.
R16. A janela mostra o progresso (`feito/total`) no botão "Verificar" e a hora da última verificação.
R17. Versão ignorada aparece como `atualizado` enquanto a última for a ignorada (veja `voltar-ignorar-novidades.md`).

## Arquivos

- `apps/gerenciador/src/agente/status.ts:12` — comparação de versões
- `apps/gerenciador/src/agente/status.ts:23` — situação de plugin
- `apps/gerenciador/src/agente/status.ts:32` — situação pelo catálogo
- `apps/gerenciador/src/agente/status.ts:70` — verificação completa
- `apps/gerenciador/src/agente/claude.ts:130` — versão mais nova no marketplace local
- `apps/gerenciador/src/agente/controller.ts:101` — `checkUpdates`
- `apps/gerenciador/src/agente/controller.ts:195` — relógios (6 horas e 1 dia)
- `apps/gerenciador/src/interface/src/features/installed/InstalledScreen.tsx:14` — botão e progresso

## Testes

- `apps/gerenciador/tests/agente/core.test.ts` — versões, commit, arquivado e parado.

## Falhas conhecidas

- Sem o comando `git`, `npm` ou `claude`, o item correspondente fica `desconhecido` sem explicar o motivo.
- `npm outdated` sem resposta é lido como "tudo em dia". `apps/gerenciador/src/agente/status.ts:105`
- Repositório renomeado ou transferido não é percebido: o `ls-remote` segue o redirecionamento do GitHub.
- Cancelar uma tarefa mata o `git ls-remote` e o `npm outdated` de uma verificação em curso (veja `fila-de-tarefas.md`).
