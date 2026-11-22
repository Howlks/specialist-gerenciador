# Correções de perda de dados e confirmação

> Estado: planejado · Área: núcleo

## O que faz

Fecha os defeitos que podem apagar a configuração da pessoa, mudar o disco sem ela confirmar ou travar o agente. Cada regra corrige uma falha anotada na spec da feature: quando o código entra, a regra passa para lá e a falha sai. Ordem de construção, em PRs curtos: R1 e R2; R3; R6, R7, R8 e R12; R11, R9 e R10.

## Regras

**Nunca perder configuração**
R1. Antes de regravar um arquivo de configuração, o código o lê. Se a leitura falha, a mudança daquele arquivo para com um erro que cita o caminho, e o arquivo fica igual, byte a byte. Vale para `~/.claude.json`, `~/.claude/settings.json`, `~/.cursor/mcp.json` e o `config.toml` do Codex, e para o arquivo do Specialist que guarda o caminho de volta: `disabled/mcp.json`, em `~/.specialist-agent`. A leitura falha com: erro que não é `ENOENT` (arquivo ausente vale como vazio); JSON que `JSON.parse` recusa, com comentário ou vírgula sobrando inclusive; JSON cujo topo não é objeto. O gerenciador tira o BOM do começo antes do `JSON.parse`. No TOML só o erro de leitura conta,, porque a mudança mexe só na linha ou na tabela do item. Muda `gerenciador/arquivos-no-disco.md` R7.
R2. Antes de regravar `~/.claude.json`, `~/.claude/settings.json`, `~/.cursor/mcp.json` ou o `config.toml` do Codex, o Specialist guarda `<arquivo>.sa-bak` com o conteúdo de antes e o mesmo modo do original. A cópia nasce na primeira gravação do arquivo em cada operação (um comando do terminal, uma chamada do conector, uma tarefa da fila ou uma chamada do agente) e troca a da operação anterior; as outras gravações da mesma operação não mexem nela. Arquivo que não existia não tem cópia. No Mac e no Linux, o arquivo regravado mantém o modo que tinha. A gravação por temporário e troca de nome continua (`apps/gerenciador/src/agente/files.ts:14-19`).
R3. `agente remover --tudo` com item desligado ou dado da pessoa na pasta recusa: sai com 1 antes de desligar o agente ou apagar qualquer coisa. Conta como item: pasta em `disabled/skills/` e conector em `disabled/mcp.json`; arquivo ilegível (R1) conta como cheio. Contam como dados da pessoa, com o nome na mensagem, `biblioteca/`, `lixeira/` e `conta/` não vazias e `perfis.json`. A mensagem traz o número de itens desligados com "ligue na janela", porque o terminal não liga o que está em `disabled/`, e os nomes dos outros dados. Sem nada disso, apaga `~/.specialist-agent` inteira, como hoje; sem `--tudo`, nada muda (`packages/cli/src/agente/instalacao.ts:273-278`). Muda `gerenciador/arquivos-no-disco.md` R8.

**Nada muda sem a pessoa confirmar**
R6. `install` recebe, além dos ids, a marca "li os avisos" da caixa do plano. Com a chave da janela, com item ou pack de uso avançado no plano que o agente monta (a conta de `gerenciador/plano-e-uso-avancado.md` R11 a R13) e sem a marca, a chamada falha com `avisos`, sem tarefa e sem pedido pendente (`apps/gerenciador/src/agente/rpc.ts:125`). Plano sem uso avançado não pede a marca. Muda `gerenciador/plano-e-uso-avancado.md` R20.
R7. `settings` com `base` no pedido, `open`, `webExport`, `webForget` e `accountErase` pedem a chave da janela. Sem ela, respondem 403 `confirmar`, sem pedido pendente, e nada muda: a pasta base fica, nada abre, nenhum `.zip` é gravado ou apagado e os dados do Drive ficam (`apps/gerenciador/src/agente/rpc.ts:196-199`, `:211`, `:227`, `:248`; `apps/gerenciador/src/agente/web.ts:101`). `settings` sem `base`, `mark`, `cancel` e `ignoreVersion` continuam sem a chave. Muda `gerenciador/confirmacao-na-janela.md` R1 e R7.

**Não travar nem enganar**
R8. Quando a chamada volta `null` pelo 403 `confirmar` (`apps/gerenciador/src/interface/src/api/http.ts:100-102`), a janela não mostra "Na fila" (`toast.queued`) nem "Desativando" (`toast.disabling`), não vai para a Fila e tira o item de `pending`, para ele não ficar ocupado. Vale para `update`, `updateAll`, `toggle`, `disableIdle`, `remove` e `confirmPlan` (`apps/gerenciador/src/interface/src/state/actions.ts:107-143`).
R9. Com o diálogo de escolher pasta aberto, ou com a lixeira esperando o PowerShell ou o `gio`, o agente continua respondendo: outras chamadas e o `/saude` voltam antes de o diálogo fechar. O limite de 10 minutos do programa continua (`apps/gerenciador/src/agente/sistema.ts:107`).
R10. Cancelar uma tarefa em `running` ou `waiting` mata só os processos que os passos dela abriram, os de passo `fn` inclusive. Processo aberto fora da fila, como os do scan e da verificação de atualizações, segue até terminar (`apps/gerenciador/src/agente/jobs.ts:212`). Muda `gerenciador/fila-de-tarefas.md` R13.
R11. Cada passo `exec` ou `shell` da fila tem dois limites (`apps/gerenciador/src/agente/jobs.ts:97`): 15 minutos sem nenhuma saída no log e 2 horas no total. Um campo `timeout` (ms) no próprio passo vale no lugar dos dois. Ao estourar, os processos do passo morrem, o passo fica `error` como numa exceção (`gerenciador/fila-de-tarefas.md` R23) e o log ganha uma linha com o limite.
R12. Cookie `sa_sessao` com `%` malformado, que `decodeURIComponent` recusa (`apps/gerenciador/src/agente/servidor.ts:107`), conta como cookie ausente: 401 `sem-sessao`, nunca 500 `interno` nem "pedido falhou" no log. A janela entra de novo pelo `/entrar`, que grava o cookie certo.

## Arquivos

- `apps/gerenciador/src/agente/files.ts:5` — `readJson` com BOM e `writeJson` com a cópia e o modo; `apps/gerenciador/src/agente/claude.ts:186` — `mcpOff`, `editMcp`, `setPlugin`, `setMcp` e `removeMcp` (R1, R2)
- `packages/cli/src/agente/instalacao.ts:253` — `remover`; `packages/cli/src/commands/agente.ts:92` — a recusa e a mensagem (R3)
- `apps/gerenciador/src/agente/rpc.ts:125` — `install` (R6), com a marca mandada por `confirmPlan` (`apps/gerenciador/src/interface/src/state/actions.ts:136`) e a conta de uso avançado da janela levada para `packages/core/src/catalog.ts:263`; `:196`, `:211`, `:227` e `:248` — a chave (R7)
- `apps/gerenciador/src/interface/src/state/actions.ts:107` — o que a janela faz depois do 403 (R8); `apps/gerenciador/src/agente/sistema.ts:104` — `run` que devolve promessa, usado também por `padraoWindows` (`:81`) (R9)
- `apps/gerenciador/src/agente/jobs.ts:72` — `runStep` com os limites (R11); `:201` — `cancel` por tarefa, com `apps/gerenciador/src/agente/exec.ts:118` (R10); `apps/gerenciador/src/agente/servidor.ts:104` — `lerCookie` (R12)

## Testes

- **Nunca perder configuração:** `apps/gerenciador/tests/agente/core.test.ts` — JSON com comentário, topo que não é objeto e erro de leitura: erro com o caminho e arquivo igual byte a byte; JSON com BOM é lido; `.sa-bak` com o conteúdo de antes, uma só por operação, e modo mantido, pulando no win32, em `editMcp`, `setPlugin`, `setMcp` e `removeMcp`, com `~/.claude.json`, `~/.claude/settings.json` e `disabled/mcp.json` (R1, R2). `packages/cli/test/agente.test.ts` — com dado da pessoa em `biblioteca/`, skill em `disabled/skills/` ou conector em `disabled/mcp.json`, `--tudo` sai com 1 e nada some; sem eles, `~/.specialist-agent` sai (R3).
- **Nada muda sem a pessoa confirmar:** `apps/gerenciador/tests/agente/confirmacao.test.ts` — com a chave, `install` de item de uso avançado sem a marca falha com `avisos` e não cria tarefa; sem a chave, `settings` com `base`, `open`, `webExport`, `webForget` e `accountErase` dão 403 e nada muda (R6, R7).
- **Não travar nem enganar:** `apps/gerenciador/tests/interface/janela.test.tsx` — com 403 em `update`, `toggle`, `remove` e `confirmPlan`, nada de "Na fila", a tela fica onde estava e o item não fica ocupado (R8). `apps/gerenciador/tests/agente/agente.test.ts` — com um `run` falso que só termina quando o teste manda, `escolherPasta` e `lixeira` esperam e o `/saude` responde antes (R9); cookie `sa_sessao=%E0%A4%A` dá 401 `sem-sessao` (R12). O diálogo de verdade não roda no CI. `apps/gerenciador/tests/agente/core.test.ts` — em `createJobs`, cancelar não mata um processo aberto fora da fila; passo sem saída por 15 min e passo além de 2 h (relógio falso) ficam `error` com a linha no log, e o `timeout` do passo vale no lugar (R10, R11).

## Falhas conhecidas

- O temporário da gravação nasce com o modo padrão, e o arquivo regravado perde o modo de antes (`apps/gerenciador/src/agente/files.ts:17`). O gerenciador não tira o BOM antes de ler (`apps/gerenciador/src/agente/files.ts:5-11`).
- A conta de uso avançado do plano só existe na janela (`apps/gerenciador/src/interface/src/lib/catalog.ts:25`); a do núcleo (`packages/core/src/catalog.ts:263`) não conta o pack que vem inteiro no plano.
- Os passos `fn` abrem processos pelo executor comum do agente, sem marca de tarefa (`apps/gerenciador/src/agente/claude.ts:93`), e `cancel` mata todos (`apps/gerenciador/src/agente/jobs.ts:212`).
- O terminal não conhece `disabled/`: só a janela liga o que está lá (`apps/gerenciador/src/agente/claude.ts:235`, `:244`).
- Fora desta spec: o `apps/web/test/exportacao.test.ts` do job `testar` da "Lançar versão" roda contra as páginas em manutenção (`scripts/manutencao.mjs:16`). A correção vai para `operacao/versao-e-lancamento.md`, num PR à parte: o script age só com uma variável que o passo de build de `.github/workflows/publicar-site.yml` define, e muda `site/manutencao.md` R3 e `operacao/publicacao-do-site-e-manutencao.md` R11.
