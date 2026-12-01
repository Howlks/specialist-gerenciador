# CLI: comandos e opções

> Estado: pronto · Área: núcleo

## O que faz

O pacote npm `specialist-agent` (versão 3.2.0) tem um executável só. Comandos e opções são em português, com apelidos em inglês. Cada comando aceita só as opções dele. O detalhe de `abrir`, `agente`, `instalar`, `link`, `voltar`, `pro`, `mcp`, `contexto`, `biblioteca` e `perfil` fica nas specs desses comandos, nesta pasta.

## Regras

R1. Comandos, apelidos e opções (`-y` é `--sim`):

| Comando (apelidos) | Opções | Faz |
|---|---|---|
| `abrir [itens]` (`app`, `gerenciador`, `manager`, `open`) | `--sem-janela` | instala e liga o agente, abre o gerenciador |
| `agente [status\|iniciar\|parar\|configurar\|remover]` (`agent`) | `--fundo`, `--tudo`, `--sem-inicio`, `--sem-atalho`, `--sem-protocolo` | gerencia o agente local |
| `catalogo [busca\|id]` (`catálogo`, `catalog`) | `--todos`, `--atualizar`, `--tipo`, `--categoria`, `--onde`, `--sistema` | lista ou detalha |
| `combos [id]` (`combo`, `packs`, `pacotes`) | `--atualizar` | lista ou detalha packs |
| `instalar <alvos>` (`install`) | `--sim`, `--simular`, `--atualizar`, `--gpu`, `--vram`, `--ram`, `--sistema`, `--avancado` | plano e execução |
| `link <url>` | nenhuma | recebe o link do site |
| `voltar <id>` (`rollback`) | nenhuma | abre a confirmação de voltar versão |
| `pc` (`doctor`) | `--gpu`, `--vram`, `--ram` | hardware e vereditos |
| `pro [instalar] [nome]` | `--sim` | Pro (fechado por padrão) |
| `mcp` (`conector`) | `--compacto` | servidor MCP por stdio |
| `contexto` (`context`) | `--ia`, `--medir`, `--todos` | custo sempre ligado por IA |
| `biblioteca [guardar\|devolver\|roteador\|listar]` (`library`) | `--ia`, `--todos`, `--simular`, `--projeto` | guarda e devolve itens |
| `perfil [nome\|fixar X\|soltar X]` (`perfis`, `profile`) | `--ia`, `--simular`, `--restaurar` | perfis por tarefa |
| `ajuda [comando]` (`help`), `versao` (`versão`, `version`) | nenhuma | |

R2. Opção desconhecida, opção de outro comando, valor faltando ou `=valor` em opção sem valor: mensagem de uso e saída 1. Exceções: R5 e R11.
R3. Opções com valor: `--tipo`, `--categoria`, `--onde`, `--gpu`, `--vram`, `--ram`, `--sistema`, `--ia`. Aceitam `--x valor` e `--x=valor`. Valor que começa com `--` é recusado; valor com um hífen só (`--tipo -h`) é aceito.
R4. `--ia` aceita `claude` (ou `claude-code`), `cursor`, `codex`, `todas` (ou `all`), sem diferença de maiúscula.
R5. Sem comando: mostra a ajuda e sai com 0; em terminal interativo, pergunta se abre o gerenciador. Com `--versao` e sem `--ajuda`, mostra só a versão. Sem comando, a opção de outro comando não é conferida.
R6. Comando desconhecido sai com 1. Se é id de item, sugere `catalogo <id>` e `instalar <id>`; se é id de pack, sugere `combos <id>`.
R7. `catalogo` esconde projeto com menos de `limiteEstrelas` estrelas (menos os `mod`) sem `--todos`.
R8. `pc` e `contexto` não aceitam argumento posicional.
R9. Erros `UsageError`, `CatalogError` e os marcados com `userInput` saem com 1. Os outros sobem até `main.ts`, que mostra "Algo deu errado" e sai com 1.
R10. Não existe comando de terminal para atualizar ou remover item do catálogo: `voltar` e `link` só abrem a confirmação no gerenciador. `biblioteca guardar`/`devolver` e `perfil` tiram e põem itens instalados no contexto da IA direto do terminal.
R11. `--ajuda`/`-h` em qualquer comando mostra a ajuda dele e sai com 0, antes de conferir as opções. `ajuda` com comando desconhecido mostra a ajuda geral.
R12. `--versao`/`-v` junto de qualquer comando mostra só a versão e sai com 0, antes de conferir as opções e os argumentos: o comando não roda. `--ajuda` vence (R11).
R13. `--` encerra as opções: o resto vira argumento. Opção curta é só `-` mais uma letra (`-h`, `-v`, `-y`); `-abc` vira argumento.
R14. Nomes em inglês: `--all`, `--update`, `--yes`, `--dry-run`, `--help`, `--version`, `--background`, `--all-data`, `--no-autostart`, `--no-window`, `--no-desktop`, `--no-protocol`, `--type`, `--category`, `--where`, `--os`, `--advanced`, `--ai`, `--measure`, `--restore`, `--compact`, `--project`. `--gpu` aceita `--placa`.
R15. `catalogo` com um termo só e sem `--tipo`, `--categoria` ou `--onde`: id de item mostra o detalhe; id de pack (ou `combo:<id>`) mostra o combo. Senão, lista. `--sistema` só muda o detalhe.
R16. `agente` sem ação faz `status`; apelidos: `start`/`ligar`, `stop`/`desligar`, `estado`, `setup`, `desinstalar`/`uninstall`. `biblioteca` sem ação lista; apelidos: `adicionar`/`add`/`store`, `return`, `router`, `list`. Ação desconhecida: uso e saída 1.
R17. `--atualizar` em `catalogo`, `combos` e `instalar` baixa o catálogo novo antes de rodar.
R18. Com Node menor que 20, sai com 1 antes de ler os argumentos.
R19. `--projeto` só vale em `biblioteca roteador`. Em `guardar`, `devolver`, `listar` ou sem ação, é erro de uso (`--projeto só serve para … biblioteca roteador`) e sai com 1, antes de ler ou mudar qualquer coisa.

## Arquivos

- `packages/cli/src/main.ts:5` — versão do Node e erro inesperado
- `packages/cli/src/args.ts:11` — comandos e apelidos; `:35` nomes das opções; `:68` opções por comando
- `packages/cli/src/run.ts:92` — distribuição, ajuda, versão e tratamento de erro
- `packages/cli/src/help.ts:219` — textos de ajuda
- `packages/cli/src/commands/biblioteca.ts:62` — `--projeto` só no roteador
- `packages/cli/src/commands/` — um arquivo por comando, menos `mcp` (`packages/cli/src/mcp/server.ts`), `ajuda` e `versao` (em `run.ts`); `item-lines.ts` é auxiliar

## Testes

- `packages/cli/test/cli.test.ts:119` — `parseArgs`: apelidos, opção desconhecida, valor faltando
- `packages/cli/test/cli.test.ts:125` — comandos de verdade: sem comando, `ajuda instalar`, `--version`, `versão`, catálogo, `pc`, `pro xpto`, comando desconhecido
- `packages/cli/test/controlador.test.ts:33-37` — `checkFlags` e `--ia`
- `packages/cli/test/flags-e-erros.test.ts` — `-v` junto de um comando, `-h` vence `-v` (R12); `--projeto` fora do roteador (R19)
- Sem teste: saída 1 para opção de outro comando, `--`.

## Falhas conhecidas

Nenhuma.
