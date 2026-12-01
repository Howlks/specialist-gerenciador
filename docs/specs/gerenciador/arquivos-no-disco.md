# Arquivos no disco

> Estado: pronto · Área: gerenciador

## O que faz

Mapa de tudo o que o agente lê e grava no computador. Tudo fica na pasta do usuário, sem administrador. `SA_HOME` troca a pasta do usuário no gerenciador e nos caminhos do agente (usado nos testes); `CLAUDE_CONFIG_DIR` troca a do Claude Code.

## Regras

R1. Dados do agente em `~/.specialist-agent/`:

| Caminho | O que tem | Quem grava |
| --- | --- | --- |
| `agente.json` | código secreto, geração, porta, pid, versão, início (modo 600) | `estado.ts` |
| `janelas.json` | sha256 das 20 chaves de janela (modo 600) | `servidor.ts` |
| `app-settings.json` | ajustes e `lastCheck` | `store.ts` |
| `registry.json` | o que o app instalou ou a pessoa marcou | `store.ts` |
| `status.json` | situação de cada coisa instalada | `controller.ts` |
| `usage.json` | índice de uso por arquivo e por dia | `usage.ts` |
| `versoes-anteriores.json` | versões para voltar e versões ignoradas | `versoes.ts` |
| `web.json` | skills levadas para a web | `web.ts` |
| `catalog.json` | catálogo baixado do site | `catalog.ts` e o terminal (`packages/cli/src/context.ts:67`) |
| `app-feed.json` | feed baixado do site | `catalog.ts` |
| `disabled/skills/` | pastas das skills desligadas | `claude.ts` |
| `disabled/mcp.json` | configuração dos conectores desligados (modo 600) | `claude.ts` |
| `lixeira/` | pastas removidas quando o sistema não tem lixeira | `sistema.ts` |
| `logs/agente.log`, `.1` | registro; passou de 1 MB, vira `.1` (`log.ts:6,25`) | `log.ts` |
| `conta/conta.json` | refresh token do Google (modo 600) | `account/cofre.ts` |
| `conta/perfil.json`, `conta/dispositivo.json` | perfil local e id do computador | `account/local.ts` |
| `agente/versoes/<v>/`, `agente/atual.json`, `agente/iniciar.mjs`, `agente/icone.*` | o agente instalado, o carregador e o ícone dos atalhos | `atualizacao.ts` e `packages/cli` |

R2. Também ficam em `~/.specialist-agent/`, gravados por outras partes: `node/` e `bin/` (instaladores), `biblioteca/`, `perfis.json` e `mcp-medidas.json` (controlador de contexto, no núcleo) e `pro/` (comando `pro`).
R3. Pasta base, `~/SpecialistAgent/` por padrão: programas e modelos instalados. `Para a web/` guarda os `.zip` das skills. O ajuste `base` troca a pasta (`apps/gerenciador/src/agente/inicio.ts:81`, `rpc.ts:226`). Item removido de um disco diferente do de `~/.specialist-agent` vai para `.sa-lixeira/` ao lado dele (veja `instalar-atualizar-ligar-remover.md`, R16).
R4. Arquivos do Claude Code que o agente lê: `~/.claude/plugins/installed_plugins.json`, `known_marketplaces.json`, os marketplaces locais, `plugin.json`, `.mcp.json` e os arquivos de conectores que o `plugin.json` aponta dentro da pasta de cada plugin (`apps/gerenciador/src/agente/claude.ts:164-165`), `~/.claude/skills/`, `~/.claude/settings.json`, `~/.claude.json` e `~/.claude/projects/` (só leitura, para o uso).
R5. Arquivos do Claude Code que o agente altera: `~/.claude/skills/` (move pastas ao ligar e desligar); `~/.claude.json` e `~/.claude/settings.json` só quando o comando `claude` não existe.
R6. Arquivo gravado por `writeJson` e `writeText` (`files.ts:62-68`) passa pela gravação do núcleo (`gravarTexto`, `packages/core/src/node/controlador/arquivos.ts:105`): vai para `<arquivo>.<pid>.sa-tmp`, é mandado para o disco (`fsync`) e troca de nome, para o arquivo novo não aparecer vazio depois de uma queda de energia; no Mac e no Linux, o temporário nasce com o modo que o arquivo tinha (ou o pedido). Se a gravação ou o `fsync` falha, o temporário sai, o arquivo de antes fica e o erro sobe. Antes de gravar, saem os temporários do mesmo arquivo com mais de 1 minuto (`<arquivo>.<pid>.sa-tmp` e o nome antigo, `<arquivo>.<pid>.tmp`), deixados por um processo que caiu. O cache do catálogo do terminal usa `<arquivo>.tmp`, sem essa limpeza (`packages/core/src/node/catalog.ts:40-45`). `agente.json`, `janelas.json`, `agente/atual.json` e `agente/iniciar.mjs` passam pela mesma gravação (`apps/gerenciador/src/agente/estado.ts:36`, `servidor.ts:145`, `atualizacao.ts:168`, `packages/cli/src/agente/instalacao.ts:85`); o carregador grava o `atual.json` com temporário próprio, `fsync` e troca de nome (`packages/cli/src/agente/caminhos.ts:64`). `conta/conta.json` é gravado direto, sem temporário.
R7. JSON que não pode ser lido vale como vazio (o padrão de cada arquivo), menos quando o arquivo vai ser regravado. Antes de mudar `~/.claude.json`, `~/.claude/settings.json` ou `disabled/mcp.json`, o agente lê o arquivo (`readJsonStrict`, `files.ts:29`). Erro de leitura que não é arquivo ausente, JSON que o `JSON.parse` recusa (com comentário ou vírgula sobrando inclusive) e topo que não é objeto fazem o passo falhar com o caminho no log, e o arquivo fica igual, byte a byte. Arquivo ausente vale como vazio. O BOM do começo sai antes do `JSON.parse`.
R8. `specialist-agent agente remover` tira os atalhos, o início automático e os links `specialist-agent://`, e apaga `agente/`, `node/` e o comando no terminal (no Windows, `bin/` e `node/` somem uns 2 segundos depois). Com `--tudo`, apaga `~/.specialist-agent` inteira, junto com `disabled/`, `biblioteca/` e `pro/`. Antes, recusa com saída 1, sem desligar o agente nem apagar nada, se a pasta guarda item na biblioteca, skill em `disabled/skills/`, conector em `disabled/mcp.json`, `perfis.json`, ou `lixeira/` ou `conta/` com conteúdo; arquivo ilegível conta como cheio. A mensagem traz quantos itens estão guardados e quantos desligados, o comando `specialist-agent biblioteca devolver --todos` e, para os desligados, "ligue na janela" (`recusaRemoverTudo`, `packages/cli/src/agente/instalacao.ts:385`; veja `nucleo/cli-abrir-e-agente.md`, R16). A pasta base, `~/.claude/` e `~/.claude.json` ficam; com `--tudo`, só saem deles o conector e a skill do roteador que o agente criou.
R9. Fora de `~/.specialist-agent`, o instalador do agente grava (`packages/cli/src/agente/instalacao.ts:120-125`):

- Linux: `~/.local/share/applications/specialist-agent.desktop` e `specialist-agent-link.desktop`, `~/.config/autostart/specialist-agent-agente.desktop`, `~/.local/bin/specialist-agent` e, pelo `xdg-mime`, `~/.config/mimeapps.list`;
- Mac: `~/Applications/` (o app), `~/Library/LaunchAgents/` (início automático) e `~/.local/bin/specialist-agent`;
- Windows: atalhos no menu Iniciar, na área de trabalho e na pasta Inicializar, e as chaves do HKCU `...\Uninstall\SpecialistAgent` e `Software\Classes\<protocolo>` (`packages/cli/src/agente/sistemas.ts:11,14`).
R10. `SA_HOME` vale no gerenciador (`apps/gerenciador/src/agente/inicio.ts:59`) e em `packages/cli/src/agente/caminhos.ts:29`. O controlador (`packages/cli/src/controlador.ts:16`), `pro/` (`packages/cli/src/pro/repo.ts:20`) e o cache do catálogo do terminal (`packages/cli/src/context.ts:16`) usam sempre a pasta real do usuário.
R11. Antes de regravar `~/.claude.json` ou `~/.claude/settings.json`, `writeConfig` (`files.ts:78`) guarda `<arquivo>.sa-bak` com o conteúdo de antes e o mesmo modo. A cópia nasce na primeira gravação do arquivo em cada operação (uma tarefa da fila ou uma chamada do agente) e troca a da operação anterior; as outras gravações da mesma operação não mexem nela. Arquivo que não existia não tem cópia.
R12. Sem o comando `claude`, a mudança em `~/.claude.json` ou `~/.claude/settings.json` passa por `editConfig` (`files.ts:101`): lê, muda e, logo antes de trocar o arquivo, confere que ele ainda tem o texto lido. Se outro programa gravou nele no meio (o Claude Code, por exemplo), lê de novo e refaz a mudança sobre o arquivo novo, até 3 tentativas; na terceira, o passo falha com o caminho no log e o arquivo fica como o outro programa deixou, sem cópia `.sa-bak` nova.

## Arquivos

- `apps/gerenciador/src/agente/env.ts:40` — todos os caminhos do gerenciador
- `apps/gerenciador/src/agente/files.ts:9` — leitura de JSON; `:29` — leitura antes de regravar; `:62` — gravação; `:78` — cópia `.sa-bak`; `:101` — ler, mudar e regravar conferindo
- `apps/gerenciador/src/agente/claude.ts:195` — conectores desligados e as mudanças em `~/.claude.json` e `settings.json`
- `apps/gerenciador/src/agente/versoes.ts:33` — arquivo das versões
- `apps/gerenciador/src/agente/web.ts:45` — arquivo da web
- `apps/gerenciador/src/agente/inicio.ts:189` — arquivo das chaves de janela
- `packages/cli/src/agente/caminhos.ts:29` — caminhos do agente instalado
- `packages/cli/src/agente/instalacao.ts:534` — remover o agente; `:450` — a recusa do `--tudo`

## Testes

- Cada arquivo é exercitado nos testes da feature dona, com uma pasta de usuário falsa (`apps/gerenciador/tests/agente/*.test.ts`).
- `apps/gerenciador/tests/agente/core.test.ts:386` — arquivo ilegível não é regravado, BOM, `.sa-bak`, modo mantido e `disabled/mcp.json` com modo 600 (R6, R7, R11).
- `packages/cli/test/agente.test.ts:645` — atalhos do Linux, ícone, remover sem e com `--tudo`; `:728` — "remover --tudo não apaga o que a pessoa guardou": a recusa (R8).
- `apps/gerenciador/tests/agente/gravacao-atomica.test.ts` — troca de nome, temporário que sai na falha e temporário órfão apagado na gravação seguinte, e `agente.json`, `janelas.json`, `atual.json` e `iniciar.mjs` trocados inteiros (R6); `editConfig` com outro programa gravando no meio (R12); `packages/core/test/gravacao-atomica.test.ts` cobre o mesmo no núcleo e `packages/cli/test/gravacao-atomica.test.ts`, a instalação e o carregador.
- De R7, só a leitura antes de regravar tem teste.

## Falhas conhecidas

- Só `agente.json`, `janelas.json`, `agente.log`, `conta/conta.json` e `disabled/mcp.json` são gravados com modo 600 (`apps/gerenciador/src/agente/estado.ts:36`, `servidor.ts:145`, `log.ts:30`, `apps/gerenciador/src/agente/account/cofre.ts:15`, `apps/gerenciador/src/agente/claude.ts:200`). Os outros herdam o padrão. O `disabled/mcp.json` guarda os tokens dos conectores em texto claro, e o modo não restringe nada no Windows (`files.ts:48`).
- `conta/conta.json` é gravado sem temporário (`apps/gerenciador/src/agente/account/cofre.ts:15`) e pode ficar pela metade se o processo cair.
- O `fsync` de R6 é só do arquivo. A pasta não é mandada para o disco: depois de uma queda de energia, a troca de nome pode não ter ficado e o arquivo volta inteiro com o conteúdo de antes. A pasta copiada por `mover` em outro disco vai para o disco antes de a origem sair, mas no Windows sem o `fsync` das pastas (veja `nucleo/controlador-biblioteca.md`, R7).
- Não há versão de formato conferida na leitura (`apps/gerenciador/src/agente/store.ts:62`, `apps/gerenciador/src/agente/web.ts:49`, `apps/gerenciador/src/agente/versoes.ts:173`): um arquivo de versão futura é lido como se fosse da atual.
- Nada limpa a `lixeira/` própria nem as `.sa-lixeira/` ao lado dos itens (`sistema.ts:213`), nem os `.zip` órfãos de `Para a web/`; esquecer um item apaga só os `.zip` dele (`apps/gerenciador/src/agente/web.ts:123-139`).
