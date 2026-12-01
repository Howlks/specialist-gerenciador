# Registro (log)

> Estado: parcial · Área: gerenciador

## O que faz

O agente escreve um registro em disco para diagnosticar problemas. Cada acontecimento é uma linha JSON. Nenhuma chamada de registro passa o código secreto ou tokens da conta; a promessa de nunca levar conteúdo de arquivos do usuário ainda não vale (veja "Falhas conhecidas").

## Regras

R1. Arquivo: `<home>/.specialist-agent/logs/agente.log`. `<home>` é a variável `SA_HOME` quando definida; sem ela, a pasta do usuário. O arquivo é criado com modo 600; a pasta `logs` é criada sem modo próprio.
R2. Formato da linha: `{ts, nivel, servico: "specialist-agent", pid, mensagem, …extra}`. Os campos de `extra` vêm depois e sobrescrevem um campo fixo de mesmo nome.
R3. Níveis: `info`, `aviso`, `erro`.
R4. Antes de cada linha, o agente lê o tamanho do arquivo. Passando de 1 MB, o arquivo vira `agente.log.1` (um só, o anterior é sobrescrito) e começa outro.
R5. Sem disco ou sem permissão, o agente segue funcionando sem registrar.
R6. Com `console` ligado (`agente iniciar` no terminal), cada linha também sai no stderr. Ela sai antes da tentativa de gravar, mesmo quando o arquivo não pode ser gravado.
R7. Mensagens de erro são cortadas em 300 caracteres e vão sem pilha.
R8. O que é registrado hoje: agente no ar (porta, versão, se é instalação), desligando, entrada recusada, chamada que falhou (método e erro), pedido que falhou, versão nova pronta, falha de atualização, reinício na versão nova, falha ao procurar versão, falha ao limpar versões antigas e falha ao carregar.
R9. Nenhuma linha leva o código secreto, tokens da conta nem conteúdo de arquivos do usuário.
R10. Chamada que falhou volta ao cliente HTTP com 500 e `{ok: false, erro}`, com o mesmo texto curto do registro. O erro `confirmar` vira 403 e não é registrado. Pedido que falhou volta com 500 e `{erro: "interno"}`.

## Arquivos

- `apps/gerenciador/src/agente/log.ts:11` — gravação e giro do arquivo
- `apps/gerenciador/src/agente/log.ts:39` — texto curto do erro
- `apps/gerenciador/src/agente/inicio.ts:45` — raiz por `SA_HOME` e criação do registro
- `apps/gerenciador/src/agente/env.ts:66` — pasta `logs`
- `apps/gerenciador/src/agente/servidor.ts:298` — registro e resposta de chamada que falhou
- `apps/gerenciador/src/agente/servidor.ts:365` — registro e resposta de pedido que falhou

## Testes

- `apps/gerenciador/tests/agente/agente.test.ts:622` — uma linha JSON com `ts`, `nivel`, `servico`, `mensagem` e o campo extra. Apesar do nome ("sem o código"), não confere a ausência do código secreto nem de token.
- Giro, falta de disco, console, corte em 300 caracteres e R9 e R10: sem teste.

## Falhas conhecidas

- R9 não vale para erros: `apps/gerenciador/src/agente/servidor.ts:298` grava a mensagem de qualquer erro lançado por um método. No Node 22, o erro do `JSON.parse` traz um trecho do texto lido, e os erros de `fs` trazem o caminho completo. Nada filtra isso. O mesmo texto volta ao cliente em `servidor.ts:299`.
- O modo 600 de `apps/gerenciador/src/agente/log.ts:29` não restringe nada no Windows, e a pasta de `log.ts:21` é criada sem modo restrito.
- Se o `renameSync` do giro falha, o erro é engolido como "primeiro registro" (`apps/gerenciador/src/agente/log.ts:26`) e o arquivo cresce sem limite.
- Um `extra` com `ts`, `nivel`, `servico`, `pid` ou `mensagem` sobrescreve o campo fixo (`apps/gerenciador/src/agente/log.ts:16`). Hoje nenhuma chamada faz isso.
- `statSync` a cada linha gravada (`apps/gerenciador/src/agente/log.ts:25`).
- As tarefas da fila não vão para o registro: instalar, atualizar, remover e seus comandos só existem no log da tarefa, na memória. Depois de reiniciar, não há histórico do que foi instalado ou removido.
- Não há registro de auditoria de quem pediu cada mudança (janela, link, terminal ou conector MCP).
- A janela não mostra o registro; só o botão que abre a pasta de dados.
