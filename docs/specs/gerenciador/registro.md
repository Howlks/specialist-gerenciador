# Registro (log)

> Estado: pronto · Área: gerenciador

## O que faz

O agente escreve um registro em disco para diagnosticar problemas. Cada acontecimento é uma linha JSON. O registro nunca leva o código secreto, tokens da conta nem o conteúdo de arquivos do usuário.

## Regras

R1. Arquivo: `~/.specialist-agent/logs/agente.log`, criado com modo 600.
R2. Formato da linha: `{ts, nivel, servico: "specialist-agent", pid, mensagem, …extra}`.
R3. Níveis: `info`, `aviso`, `erro`.
R4. Passando de 1 MB, o arquivo vira `agente.log.1` (um só, o anterior é sobrescrito) e começa outro.
R5. Sem disco ou sem permissão, o agente segue funcionando sem registrar.
R6. Com `console` ligado (`agente iniciar` no terminal), cada linha também sai no stderr.
R7. Mensagens de erro são cortadas em 300 caracteres e vão sem pilha.
R8. O que é registrado hoje: agente no ar (porta, versão, se é instalação), desligando, entrada recusada, chamada que falhou (método e erro), pedido que falhou, versão nova pronta, falha de atualização, reinício na versão nova, falha ao procurar versão, falha ao limpar versões antigas e falha ao carregar.

## Arquivos

- `apps/gerenciador/src/agente/log.ts:11` — gravação e giro do arquivo
- `apps/gerenciador/src/agente/log.ts:39` — texto curto do erro
- `apps/gerenciador/src/agente/inicio.ts:46` — criação do registro
- `apps/gerenciador/src/agente/servidor.ts:298` — registro de chamada que falhou

## Testes

- `apps/gerenciador/tests/agente/agente.test.ts` — uma linha JSON por evento, sem o código.

## Falhas conhecidas

- As tarefas da fila não vão para o registro: instalar, atualizar, remover e seus comandos só existem no log da tarefa, na memória. Depois de reiniciar, não há histórico do que foi instalado ou removido.
- Não há registro de auditoria de quem pediu cada mudança (janela, link, terminal ou conector MCP).
- A janela não mostra o registro; só o botão que abre a pasta de dados.
