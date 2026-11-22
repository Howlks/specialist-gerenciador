# Gerenciador em todas as IAs

> Estado: planejado · Área: gerenciador

## O que faz

O gerenciador passa a enxergar o Cursor e o Codex, além do Claude Code. Esta primeira fatia é a leitura: Instalados lista as skills e os conectores MCP das três IAs, com a IA de cada um, e a skill que tem repositório git atualiza e volta versão como no Claude Code. Ligar, desligar, remover, instalar e o Uso nas outras duas IAs ficam para a spec seguinte, `gerenciar-cursor-e-codex` (veja "Falhas conhecidas"). Hoje nenhum código deste repositório lê o Cursor nem o Codex.

## Regras

**Ler**
R1. Para cada IA presente entre Cursor e Codex (a pasta de configuração dela existe: `~/.cursor`; `~/.codex` ou `CODEX_HOME`), o scan lê as pastas e a configuração dela (`~/.cursor/skills` e `~/.cursor/mcp.json`; `~/.agents/skills`, `~/.codex/skills` e `~/.codex/config.toml`) com `home`, `env` e `os` do agente, sem projeto aberto, e cria uma entrada por skill e por conector MCP do escopo `usuario`. IA ausente não dá entrada nem erro. A fonte entra depois dos conectores do Claude Code e antes das pastas, e as entradas contam como achadas em R7 e R10 de `escanear-instalados.md`. Muda `escanear-instalados.md` R1.
R2. O scan só lê: não roda comando e não grava em arquivo de IA nem em `~/.specialist-agent`. A foto dos arquivos antes e depois é igual. Arquivo de IA ausente ou ilegível deixa a IA sem aquela fonte; as outras fontes e as outras IAs saem iguais.
R3. Chave da entrada: `cursor:skill:<pasta>`, `cursor:mcp:<nome>`, `codex:skill:<pasta>` e `codex:mcp:<nome>`. As chaves do Claude Code não mudam, porque `registry.json`, `status.json` e `versoes-anteriores.json` as usam. `Entry` ganha `ia` (`claude`, `cursor` ou `codex`; `claude` segue sendo o Claude Code): plugin, skill e conector do Claude Code ganham `claude`; pasta, programa e "já tenho" ficam sem. Muda `escanear-instalados.md` R8.
R4. Cada coisa aparece uma vez, na IA dona da pasta. A skill que o Cursor lê de `~/.claude/skills`, de `~/.codex/skills` ou, com o Codex presente, de `~/.agents/skills` não vira entrada dele: `~/.claude/skills` é do Claude Code, `~/.codex/skills` é do Codex, e `~/.agents/skills` é do Codex e só é do Cursor sem o Codex (as regras de pasta ficam em `other-ias.ts`).
R5. Campos da entrada: `source` e `kind` `skill` ou `mcp`; `id` é a pasta ou o nome do conector; `scope` é `user`; `enabled` é o estado ligado do item (skill com `enabled = false` em `[[skills.config]]` do Codex, e conector desligado, saem `false`). A skill traz `path`, `description`, `commit` e `remote` lidos do git da pasta (R5 de `escanear-instalados.md`) e `tokens` pela conta `descrição/4 + 20` de `scanner.ts`. O conector traz `description`, `transport`, `alwaysLatest` e `version` como em R14 de escanear, sem `tokens`.
R6. A ligação ao catálogo é a de `escanear-instalados.md` R9, com o mesmo índice e resposta única: skill pelo nome e, sem ele, pelo repositório git; conector pelo nome. `installedIds` (`apps/gerenciador/src/interface/src/state/derived.ts:15`) ignora entrada de `ia` `cursor` ou `codex`: o instalar de hoje põe a coisa no Claude Code, então o item que só está no Cursor segue oferecido em Descobrir, Packs e na gaveta.
R7. `can` da skill: `toggle` falso, `remove` falso, `open` verdadeiro e `update` verdadeiro só com remoto. `can` do conector: tudo falso. `toggle` e `remove` dessas entradas devolvem `null` e nada entra na fila (`instalar-atualizar-ligar-remover.md` R17). A skill com remoto segue as regras de hoje, sem mudança e com a confirmação na janela: a situação vem de `git ls-remote` (`verificar-atualizacoes.md` R4), atualizar guarda a versão e roda `git pull --ff-only` na pasta real (`instalar-atualizar-ligar-remover.md` R6 e R8) e voltar usa `reset --keep` (`voltar-ignorar-novidades.md` R4).
R8. `CODEX_HOME` do ambiente do agente vale para o Codex. O Cursor lê `~/.claude/skills` fixo, sem `CLAUDE_CONFIG_DIR`. Muda a falha de `CODEX_HOME` em `escanear-instalados.md`.

**Mostrar**
R9. Em Instalados, a linha de origem da skill do Cursor e do Codex é `<IA> · <pasta, com ~ no lugar da casa>`, e a do conector é `<IA> · MCP · <descrição>`. Com entradas de mais de uma IA aparece uma fileira de chips `Todas`, `Claude Code`, `Cursor` e `Codex`, só das IAs com ao menos 1 entrada, cada uma com a contagem. Entrada sem `ia` só aparece em `Todas`. O filtro fica na memória e os textos saem em português e inglês. Fileira nova ao lado de R7 e R8 de `tela-instalados.md`.
R10. Entrada de `ia` `cursor` ou `codex` não tem uso: `usageOf` e `usageForEntry` dão `null`, a coluna mostra `—` (`tela-instalados.md` R13), e ela não entra em "sem uso" nem nas linhas da tela Uso. O histórico do Claude Code nunca é atribuído a ela pelo nome. Muda `uso.md` R9 a R11.

## Arquivos

- `apps/gerenciador/src/agente/scanner.ts:179` — `scan`: junta a fonte nova em `:182` e põe os `itemId` dela em `known` (`:183`) (R1)
- novo: `apps/gerenciador/src/agente/other-ias.ts` — lê as pastas do Cursor e do Codex, aplica a dona da pasta e monta as entradas (R1 a R8)
- `apps/gerenciador/src/agente/env.ts:41` — a pasta do Claude Code, que o Cursor também lê (R4, R8)
- `apps/gerenciador/src/shared/types.ts:31` — `Entry` ganha `ia` (R3)
- `apps/gerenciador/src/interface/src/state/derived.ts:15` — `installedIds` (R6); `:53` — `usageOf` (R10); `:92` — `sourceLine` (R9)
- `apps/gerenciador/src/agente/usage.ts:183` — `usageForEntry` (R10); `apps/gerenciador/src/interface/src/features/usage/UsageScreen.tsx:63` — linhas da tela Uso (R10)
- `apps/gerenciador/src/interface/src/features/installed/EntryTable.tsx:18` e `apps/gerenciador/src/interface/src/state/store.ts:43` — fileira de chips e filtro por IA (R9); textos em `apps/gerenciador/src/interface/src/i18n/pt/base.ts:124` e `apps/gerenciador/src/interface/src/i18n/en/base.ts:125`
- `apps/gerenciador/src/interface/src/api/demo/data.ts:35` — entradas do Cursor e do Codex no modo demonstração

## Testes

- **Ler (R1 a R8):** `apps/gerenciador/tests/agente/core.test.ts` (muda) — pasta de usuário falsa com Cursor (skill com `.git`, `mcp.json` com `playwright`), Codex (`CODEX_HOME` próprio, `config.toml` com conector `enabled = false` e `[[skills.config]]` desligando uma skill) e uma skill em `~/.claude/skills`: as chaves de R3; a skill do Claude vira uma entrada só; `~/.agents/skills` é do Codex com ele e do Cursor sem ele; `ia`, `enabled`, `tokens` pela conta do scanner e `itemId` pelo índice do catálogo; sem `~/.cursor`, nenhuma entrada; `mcp.json` quebrado deixa o resto; foto dos arquivos igual antes e depois.
- **Atualizar e voltar (R7):** `apps/gerenciador/tests/agente/versoes.test.ts` (muda) — entrada `cursor:skill:` com remoto: `can.update` verdadeiro, o passo é o `pull` na pasta real e a versão é guardada; sem remoto, `can.update` falso. `apps/gerenciador/tests/agente/confirmacao.test.ts` (muda) — `toggle` e `remove` de `cursor:mcp:` e de `codex:skill:` devolvem `null`.
- **Mostrar (R6, R9, R10):** `apps/gerenciador/tests/interface/app.test.tsx` (muda) — demo com uma skill do Cursor e uma do Codex: origem escrita, chips com contagem e filtro, `—` no uso, tela Uso sem elas e item só do Cursor ainda oferecido em Descobrir.

## Falhas conhecidas

- O scan só monta a lista com as fontes do Claude Code (`apps/gerenciador/src/agente/scanner.ts:182`, `apps/gerenciador/src/agente/env.ts:40`), e `Entry` não tem `ia` (`apps/gerenciador/src/shared/types.ts:31`). A chave é `skill:<pasta>` (`apps/gerenciador/src/agente/scanner.ts:83`): duas IAs com a mesma pasta dividiriam o `registry.json`, o `status.json` e as versões guardadas.
- `toggleSteps` e `removeSteps` mexem só em `~/.claude` e em `~/.specialist-agent/disabled` (`apps/gerenciador/src/agente/ops.ts:119`, `apps/gerenciador/src/agente/claude.ts:235`): com `can.toggle` verdadeiro numa skill do Cursor, o passo moveria a pasta errada. Por isso R7.
- O uso é atribuído pelo nome (`apps/gerenciador/src/interface/src/state/derived.ts:63-66`), e a tela Uso conta toda skill e conector como 0 uso (`apps/gerenciador/src/interface/src/features/usage/UsageScreen.tsx:63`). Sem R10, a skill do Cursor tomaria o uso da do Claude Code.
- `sourceLine` escreve `~/.claude/skills/` para toda skill (`apps/gerenciador/src/interface/src/state/derived.ts:94`).
- suspeita: com `CLAUDE_CONFIG_DIR` definido, o conteúdo de `~/.claude/skills` que o Cursor lê não é listado por ninguém: o Claude Code do gerenciador lê a pasta trocada (`apps/gerenciador/src/agente/env.ts:41`) e R4 tira a skill do Cursor.
- suspeita: skill instalada em mais de uma IA por link simbólico para a mesma pasta aparece uma vez por IA, e uma atualização roda o `git pull` na pasta real e vale para todas (`apps/gerenciador/src/agente/ops.ts:102`).
- Só o escopo do usuário: regras, comandos e agentes do Cursor, conectores e skills de projeto não aparecem, como os conectores de projeto do Claude Code em `escanear-instalados.md`.
- Fora desta spec: ligar, desligar e remover skill e conector do Cursor e do Codex (`apps/gerenciador/src/agente/ops.ts:119`). Dona: `gerenciar-cursor-e-codex`.
- Fora desta spec: instalar no Cursor e no Codex (`packages/core/src/filtros.ts:158`). Dona: `gerenciar-cursor-e-codex`, que deriva a receita (skill com o `-a` da IA, conector a partir do campo `mcp` de `instalar-pela-web.md` R14, plugin só no Claude Code), mostra a IA de destino no plano da janela e passa `installedIds` a ser por IA.
- Fora desta spec: uso de skill e conector do Cursor e do Codex. Dona: `gerenciar-cursor-e-codex`; até lá vale R10 e a coluna mostra `—`.
