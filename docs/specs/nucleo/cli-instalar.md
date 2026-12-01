# CLI: instalar

> Estado: parcial · Área: núcleo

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
R14. Passo `exec` com `unlessExists` é pulado quando a pasta já existe e, com `cloneOf`, é um clone desse endereço ("Vou usar ela como está, sem atualizar"). Pasta que existe e não é clone desse endereço faz o item falhar, sem mexer nela (`nucleo/plano-de-instalacao.md` R24).
R15. Passo `shell` roda com `shell: true`; passo `exec` roda sem shell. A saída vai direto para o terminal.
R16. Resumo final: prontos, manuais, pulados e com problema. Saída 1 quando algum item falhou.
R17. Tudo roda como usuário comum. `sudo` só aparece nos pacotes de sistema do Linux.
R18. Plano sem item ativo (tudo pulado no sistema): imprime `Nada para instalar no <sistema>` e sai com 0, antes do `--simular` e da pergunta.
R19. `--gpu`, `--vram` e `--ram` valem por cima do hardware detectado. Sem detecção (simulação ou nenhum item precisa), partem de um computador vazio.
R20. Passo `shell` marcado `lenient` (marketplace já adicionado) não para o item, nem com erro ao rodar nem com código diferente de 0.
R21. Passo com `cwd` que não existe falha sem rodar o comando.
R22. Depois dos pré-requisitos, o que ainda falta sai em "Ainda não encontrei: …". Cada item que precisa dele mostra "Atenção: falta …" e roda mesmo assim.
R23. Antes de tudo, o PATH ganha `~/.local/bin`; no Mac, `/opt/homebrew/bin` e `/usr/local/bin`; no Linux, `/home/linuxbrew/.linuxbrew/bin`. No Windows, depois dos pré-requisitos, ganha o PATH de Machine e User lido pelo PowerShell; sem PowerShell, segue com o atual.
R24. O resumo traz "Como usar" de cada item pronto ou manual que tem `run`. Quando o plano instala o Claude Code, traz a dica de primeiro uso.
R25. Código `SA-` inválido e código com item fora do catálogo têm mensagens próprias; a segunda sugere `--atualizar`.
R26. Os packs de uso avançado são os pedidos pelo nome e os que valem para os itens ativos do plano.
R27. A recusa de `--sistema` sem `--simular` vem depois do download do `--atualizar` e da conferência dos alvos: alvo desconhecido dá o erro de R2 primeiro.
R28. Item com estado `manual` conta como manual no resumo mesmo quando todos os passos rodaram.
R29. Pasta que não dá para criar (sem permissão, arquivo no caminho) mostra `Não consegui criar a pasta …` com o código do erro. No passo `mkdir`, para só aquele item (R12). Na pasta base, nada roda: todo item ativo sai em "Com problema" no resumo, sem a linha da pasta, e a saída é 1.
R30. Item que falha não é desfeito. Se algum passo `mkdir`, `exec` ou `shell` já tinha rodado, o terminal diz `Não desfiz o que já tinha rodado antes do erro` e lista esses passos; a linha "Com problema" do resumo pede para ver também `o que ficou no lugar`. Não contam, porque não mudaram nada: o `mkdir` de uma pasta que já existia, o `exec` pulado por R14 e o `shell` `lenient` que deu erro (R20).

## Arquivos

- `packages/cli/src/commands/instalar.ts:42` — `cmdInstalar`
- `packages/cli/src/commands/instalar.ts:18` — `readPC`, hardware detectado e opções `--gpu`, `--vram`, `--ram`
- `packages/cli/src/commands/instalar.ts:29` — `reportUnknown`, mensagens de alvo desconhecido
- `packages/cli/src/install/execute.ts:122` — `executePlan`
- `packages/cli/src/install/execute.ts:61` — `runStep`; `:45` — `criarPasta`
- `packages/cli/src/install/execute.ts:15` e `:25` — `extendPath` e `refreshPath`
- `packages/cli/src/install/print.ts` — impressão do plano e dos avisos

## Testes

- `packages/cli/test/cli.test.ts` — sem alvo, id errado com sugestão, simulação, código `SA-`, aviso de uso avançado, `--sistema`
- `packages/cli/test/avancado.test.ts` — `--sim` não basta com uso avançado
- `packages/cli/test/execucao-do-plano.test.ts` — pasta do passo `mkdir` e pasta base que não dá para criar (R29), passos que ficaram no lugar depois do erro, sem a pasta que já existia, o `exec` pulado e o `shell` `lenient` com erro (R30)
- `packages/cli/test/pasta-do-clone.test.ts` — pasta que já existe e não é clone do endereço faz o item falhar sem mudar; clone do mesmo endereço é usado (R14)
- `executePlan` e `runStep` (R11 a R13, R15, R16, R20 a R24, R28): sem teste.

## Falhas conhecidas

- Falha num passo de pré-requisito é ignorada: o retorno de `runStep` não é lido (`packages/cli/src/install/execute.ts:135`).
- Não há checagem de integridade do que é baixado (veja `plano-de-instalacao.md`).
- O selo de segurança do item não bloqueia nem aparece como pergunta extra.
