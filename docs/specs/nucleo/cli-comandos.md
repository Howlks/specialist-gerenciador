# CLI: comandos e opções

> Estado: pronto · Área: núcleo

## O que faz

O pacote npm `specialist-agent` (versão 3.2.0, Node 20 ou mais novo) tem um executável só. Os comandos são em português, com apelidos em inglês. Cada comando aceita só as opções dele.

## Regras

R1. Todo comando aceita `--ajuda`/`-h` e `--versao`/`-v`.

| Comando (apelidos) | Opções | Faz |
|---|---|---|
| `abrir [itens]` (`app`, `gerenciador`, `manager`, `open`) | `--sem-janela` | instala e liga o agente, abre o gerenciador |
| `agente <status\|iniciar\|parar\|configurar\|remover>` (`agent`) | `--fundo`, `--tudo`, `--sem-inicio`, `--sem-atalho`, `--sem-protocolo` | gerencia o agente local |
| `catalogo [busca\|id]` (`catalog`) | `--todos`, `--atualizar`, `--tipo`, `--categoria`, `--onde`, `--sistema` | lista ou detalha |
| `combos [id]` (`combo`, `packs`, `pacotes`) | `--atualizar` | lista ou detalha packs |
| `instalar <alvos>` (`install`) | `--sim`/`-y`, `--simular`, `--atualizar`, `--gpu`, `--vram`, `--ram`, `--sistema`, `--avancado` | plano e execução |
| `link <url>` | nenhuma | recebe o link do site |
| `voltar <id>` (`rollback`) | nenhuma | abre a confirmação de voltar versão |
| `pc` (`doctor`) | `--gpu`, `--vram`, `--ram` | hardware e vereditos |
| `pro [instalar] [nome]` | `--sim` | Pro (fechado por padrão) |
| `mcp` (`conector`) | `--compacto` | servidor MCP por stdio |
| `contexto` (`context`) | `--ia`, `--medir`, `--todos` | custo sempre ligado por IA |
| `biblioteca [guardar\|devolver\|roteador\|listar]` (`library`) | `--ia`, `--todos`, `--simular`, `--projeto` | guarda e devolve itens |
| `perfil [nome\|fixar X\|soltar X]` (`perfis`, `profile`) | `--ia`, `--simular`, `--restaurar` | perfis por tarefa |
| `ajuda [comando]`, `versao` | | |

R2. Opção desconhecida, opção de outro comando ou valor faltando: mensagem de uso e saída 1.
R3. Opções com valor: `--tipo`, `--categoria`, `--onde`, `--gpu`, `--vram`, `--ram`, `--sistema`, `--ia`. Aceitam `--x valor` e `--x=valor`.
R4. `--ia` aceita `claude` (ou `claude-code`), `cursor`, `codex`, `todas` (ou `all`).
R5. Sem comando: mostra a ajuda. Em terminal interativo, pergunta se abre o gerenciador.
R6. Comando desconhecido que é id de item ou de pack sugere `catalogo <id>` ou `combos <id>`. Saída 1.
R7. `catalogo` esconde projeto com menos de `limiteEstrelas` (menos os `mod`) sem `--todos`.
R8. `pc` e `contexto` não aceitam argumento posicional.
R9. Erros `UsageError`, `CatalogError` e os marcados com `userInput` saem com 1. Os outros sobem.
R10. Não existe comando de terminal para atualizar, remover, ligar ou desligar item do catálogo: isso fica no gerenciador e nos links.

## Arquivos

- `packages/cli/src/args.ts:11` — comandos e apelidos
- `packages/cli/src/args.ts:68` — opções por comando
- `packages/cli/src/run.ts:92` — distribuição e tratamento de erro
- `packages/cli/src/help.ts` — textos de ajuda
- `packages/cli/src/commands/` — um arquivo por comando

## Testes

- `packages/cli/test/cli.test.ts` — argumentos e comandos de verdade
- `packages/cli/test/controlador.test.ts` — argumentos de contexto, biblioteca e perfil

## Falhas conhecidas

- `--projeto` é aceito em `biblioteca guardar` e `devolver`, mas só tem efeito em `biblioteca roteador` (`packages/cli/src/args.ts:81`).
- `docs/ARQUITETURA.md:48` lista só 8 comandos; faltam `link`, `voltar`, `contexto`, `biblioteca` e `perfil`.
