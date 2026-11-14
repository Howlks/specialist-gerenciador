# Correções antes de abrir

> Estado: planejado · Área: núcleo e gerenciador

## O que faz

Fecha os defeitos que podem apagar a configuração da pessoa, mudar o disco sem ela confirmar ou deixar a instalação parada. São pré-requisito para abrir o repositório. Cada item some daqui quando ganhar teste e sair de "Falhas conhecidas" da spec de origem.

## Regras

**Nunca perder configuração**

R1. Quem regrava `~/.claude.json`, `~/.claude/settings.json`, `~/.cursor/mcp.json` ou o `config.toml` do Codex lê antes e aborta se o arquivo existir e não der para ler. Arquivo ilegível nunca vira `{}`. Vale para a biblioteca (`packages/core/src/node/controlador/biblioteca.ts:132`, `:188`, `:209`, `:237`) e para o agente (`apps/gerenciador/src/agente/claude.ts:199`, `:211`).
R2. A gravação é atômica (arquivo temporário e troca) e guarda uma cópia `.bak` da última versão boa.
R3. `agente remover --tudo` não apaga `~/.specialist-agent/biblioteca` com itens guardados: devolve tudo antes, ou recusa e explica (`packages/cli/src/agente/instalacao.ts:274`).

**Nada muda sem a pessoa confirmar**

R4. `ativar_perfil` pelo conector MCP devolve o plano e pede a confirmação na janela, como a instalação. Só executa direto com o agente parado se a chamada trouxer `confirmado: true` (`packages/cli/src/mcp/controlador.ts:48`).
R5. Cliente MCP desconhecido não é tratado como Claude Code: as ferramentas que mudam o disco recusam e dizem quais IAs são atendidas (`packages/cli/src/controlador.ts:29`).
R6. O agente confere a marca "li os avisos" no `install` de item de uso avançado (`apps/gerenciador/src/agente/rpc.ts:125`).
R7. `webExport`, `open` e a troca da pasta base pedem a chave da janela (`apps/gerenciador/src/agente/rpc.ts:199`, `:211`, `:227`).

**Não travar nem enganar**

R8. A janela trata o 403 `confirmar`: sem aviso "Na fila", sem ir para a Fila e sem deixar o item preso como ocupado (`apps/gerenciador/src/interface/src/state/actions.ts:107`).
R9. O seletor de pasta e a lixeira não usam `spawnSync`: o servidor continua respondendo (`apps/gerenciador/src/agente/sistema.ts:107`, `:164`, `:191`).
R10. Cancelar uma tarefa mata só os processos dela (`apps/gerenciador/src/agente/jobs.ts:212`).
R11. Cada passo da fila tem limite de tempo (`apps/gerenciador/src/agente/jobs.ts:97`).
R12. Cookie malformado responde 400, não 500 (`apps/gerenciador/src/agente/servidor.ts:107`).
R13. `biblioteca guardar` com alvo que não existe ou é ambíguo sai com erro e lista as opções (`packages/cli/src/commands/biblioteca.ts:74`).
R14. O conector registrado no Cursor e no Codex usa `cmd /c npx` no Windows, como no Claude (`packages/core/src/node/controlador/cursor.ts:64`, `codex.ts:76`), e o plugin também (`plugins/specialist-agent/.mcp.json`).
R15. Lançar versão funciona com a manutenção ligada: o teste de exportação roda antes da troca das páginas (`apps/web/test/exportacao.test.ts:39`, `scripts/manutencao.mjs`).
R16. Segredo em argumento ou endereço de conector MCP não entra no manifesto nem no resumo de `achar_skills`: a descrição guarda só o comando e o nome do pacote (`packages/core/src/node/controlador/adaptador.ts:211`). Os arquivos de conector guardado e desligado ficam com modo 600.

## Arquivos

Os de cada regra, acima.

## Testes

Cada regra entra com o teste dela: R1 a R3 em `packages/core/test/controlador-biblioteca.test.ts` e `apps/gerenciador/tests/agente/core.test.ts`; R4 e R5 em `packages/cli/test/controlador.test.ts`; R6 a R12 em `apps/gerenciador/tests/`.

## Falhas conhecidas

- Todas as regras acima descrevem defeitos lidos no código, ainda sem correção.
