# CLI: instalar

> Estado: pronto · Área: núcleo

## O que faz

`specialist-agent instalar <alvos>` mostra o plano com todos os comandos, pede confirmação e executa passo a passo no terminal. É o único caminho que instala sem o gerenciador.

## Regras

R1. Sem alvo: mensagem de uso e saída 1.
R2. Alvo desconhecido: lista os problemas, sugere ids parecidos, não instala nada, saída 1.
R3. `--atualizar` baixa o catálogo antes (veja `catalogo-validar-baixar.md`).
R4. `--sistema win|mac|linux` só funciona com `--simular`. Sem ele é erro de uso.
R5. Simulando outro sistema, os pré-requisitos aparecem como se faltassem e o hardware não é detectado.
R6. O hardware só é detectado quando algum item depende de placa ou usa `{TORCH}`.
R7. O plano é sempre impresso antes de qualquer pergunta.
R8. Uso avançado: o aviso sai antes da pergunta. `--sim` sozinho é recusado com saída 1; precisa de `--sim --avancado`.
R9. `--simular`: imprime o plano e sai com 0, sem instalar.
R10. Sem `--sim`, pergunta `[s/N]`. Resposta diferente de sim cancela com saída 0.
R11. Execução: cria a pasta base, roda os passos de pré-requisito, relê o PATH, roda os passos de cada item.
R12. Um passo com erro para o item; os próximos itens continuam.
R13. Passo `open` não abre o navegador: imprime o link.
R14. Passo `exec` com `unlessExists` é pulado quando a pasta já existe.
R15. Passo `shell` roda com `shell: true`; passo `exec` roda sem shell. A saída vai direto para o terminal.
R16. Resumo final: prontos, manuais, pulados e com problema. Saída 1 quando algum item falhou.
R17. Tudo roda como usuário comum. `sudo` só aparece nos pacotes de sistema do Linux.

## Arquivos

- `packages/cli/src/commands/instalar.ts:42` — `cmdInstalar`
- `packages/cli/src/install/execute.ts:91` — `executePlan`
- `packages/cli/src/install/execute.ts:37` — `runStep`
- `packages/cli/src/install/print.ts` — impressão do plano e dos avisos

## Testes

- `packages/cli/test/cli.test.ts` — simulação, alvos desconhecidos, `--sistema`
- `packages/cli/test/avancado.test.ts` — `--sim` não basta com uso avançado

## Falhas conhecidas

- Falha num passo de pré-requisito é ignorada: o retorno de `runStep` não é lido (`packages/cli/src/install/execute.ts:98`).
- Não há rollback: o que um item instalou antes de falhar fica no lugar.
- Não há checagem de integridade do que é baixado (veja `plano-de-instalacao.md`).
- O selo de segurança do item não bloqueia nem aparece como pergunta extra.
