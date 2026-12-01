# Relatório de segurança

> Estado: planejado · Área: núcleo e gerenciador

## O que faz

Um comando e um botão geram o relatório do que está instalado nas IAs deste computador: o selo de cada item, o que ficou fora do catálogo e os sinais de risco na configuração. O relatório é um arquivo que a pessoa decide a quem mostrar. Nada sai do computador.

## Regras

R1. `specialist-agent relatorio` lê o inventário do controlador nas IAs presentes (Claude Code, Cursor e Codex) e o catálogo carregado. `--ia` limita a uma. Só lê: não grava configuração nem faz pedido de rede (só `--atualizar` baixa o catálogo).
R2. Cada coisa instalada entra numa de três listas: do catálogo, com o selo efetivo, a data da verificação e a contagem de achados por nível; em `risco`, quando o selo efetivo é `risco`; fora do catálogo, sem selo, com o texto "não lido".
R3. Sinais da configuração, um por linha, com o arquivo e o nome do item e sem o valor: segredo em texto aberto no comando, nos argumentos, no endereço ou no `env` de um conector; conector por `http:`; conector sem versão fixada (`@latest` ou sem versão); `permissions.defaultMode` em `bypassPermissions` no `settings.json` do Claude Code.
R4. Conta como segredo: chave de `env` cujo nome traz `KEY`, `TOKEN`, `SECRET` ou `PASSWORD` com valor que não é referência a variável (`${...}`), e argumento ou endereço com valor no formato de chave conhecida.
R5. O relatório nunca traz valor de segredo, conteúdo de arquivo, nome de projeto nem a pasta do usuário por extenso: o caminho sai com `~`.
R6. Saída: texto no terminal; `--arquivo <caminho>` grava Markdown; `--json` imprime JSON. Sem `--arquivo`, nada vai para o disco. Arquivo que já existe só é trocado com `--sobrescrever`.
R7. O cabeçalho traz a data, a versão do Specialist Agent, a data do catálogo e dois avisos fixos: "analisado" não quer dizer "seguro", e item fora do catálogo não foi lido.
R8. Código de saída: 0 sem item em `risco` e sem segredo em texto aberto; 2 com algum. `--sem-falhar` sai sempre com 0.
R9. Na janela, a tela Instalados ganha "Relatório de segurança", com o mesmo conteúdo. "Salvar" pede a pasta e a chave da janela, como toda gravação (`gerenciador/confirmacao-na-janela.md`); ver o relatório não pede.
R10. A conta fica no núcleo, uma vez: terminal e janela chamam a mesma função.
R11. Todo texto existe em português e inglês e não usa "seguro", "segura", "safe" nem "secure" fora dos avisos de R7.

## Arquivos

- `packages/core/src/controlador/relatorio.ts` (novo, puro) — listas, sinais e formato (R2 a R5, R7, R10)
- `packages/cli/src/commands/relatorio.ts` (novo) — saída, arquivo e código de saída (R1, R6, R8)
- `packages/cli/src/args.ts:9` e `:11` — comando `relatorio` (`report`) e as opções novas
- `packages/core/src/controlador/descricao-mcp.ts:30` — a descrição do conector, que já sai sem argumento nem endereço inteiro (`nucleo/controlador-biblioteca.md` R18) e é a que o relatório mostra (R5)
- `packages/core/src/node/controlador/claude.ts:145` — inventário do Claude Code (R1)
- `apps/gerenciador/src/agente/rpc.ts:127` — chamada nova de leitura, ao lado de `scan`, e a de salvar, com a chave (R9)
- `apps/gerenciador/src/interface/src/features/installed/` — botão e tela (R9)

## Testes

- `packages/core/test/relatorio.test.ts` (novo) — as três listas; cada sinal de R3; referência a variável não conta; valor de segredo e nome de projeto fora da saída; caminho com `~`; avisos do cabeçalho (R2 a R5, R7).
- `packages/cli/test/relatorio.test.ts` (novo), com casa falsa — `--ia`; `--arquivo` e `--sobrescrever`; `--json`; códigos 0 e 2; nenhum pedido de rede (`fetch` falso que falha); configuração igual depois (R1, R6, R8).
- `apps/gerenciador/tests/agente/core.test.ts` — ver sem a chave, salvar com a chave (R9).

## Falhas conhecidas

- O scanner da janela só enxerga o Claude Code (`gerenciador/escanear-instalados.md`, "Falhas conhecidas"); o relatório usa o inventário do controlador do núcleo, que lê as três IAs.
- Item fora do catálogo sai como "não lido" até `planejado/analisar-item-de-fora.md`.
- Fora desta spec: relatório de vários computadores juntos; enviar o relatório a alguém; uso dos últimos 30 dias (`gerenciador/uso.md`).
