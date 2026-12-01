# Catálogo privado ao lado do público

> Estado: planejado · Área: núcleo

## O que faz

A pessoa ou a equipe aponta o Specialist Agent para um repositório Git próprio, com itens e packs no mesmo formato do catálogo. Eles aparecem junto dos públicos, marcados como privados, e um pack pode misturar os dois. O acesso é o do Git da pessoa: o projeto não lê nem guarda credencial. Parte do `pro instalar` (`nucleo/cli-pro.md`), que baixa pastas de agentes e skills de um repositório fixo e fica como está.

## Regras

**Apontar o repositório (terminal)**
R1. O comando `privado` está sempre ligado, sem chave de build, de plano nem `SPECIALIST_PRO_REPO`. `specialist-agent privado adicionar <url>` só aceita `https://host/caminho` sem usuário, senha, `?` nem `#`. Outro endereço (`http`, `ssh`, `git@`, com `token@`; `ssh` não é aceito) sai com 1 antes de rodar o Git; com usuário ou senha, a mensagem manda usar `gh auth login` e `gh auth setup-git`. A opção `--sim` vale em `adicionar` e `remover`.
R2. Sem Git, sai com 1 (`nucleo/cli-pro.md` R5). Antes de baixar, mostra o endereço, avisa que instalar um item roda os comandos do catálogo neste computador e que a IA ligada pelo conector vê nome e resumo dos itens, e pergunta "Continuar? [s/N]" (não é o padrão). `--sim` pula a pergunta. Sem terminal e sem `--sim`, sai com 1 sem gravar. Resposta diferente de sim: "Nada foi gravado", saída 0.
R3. Clona com `git clone --depth 1 <url> ~/.specialist-agent/privado`, com `GIT_TERMINAL_PROMPT=0` (`nucleo/cli-pro.md` R6 e R16). Sem acesso, explica o `gh auth login` e sai com 1. Nenhum código lê, grava ou repassa credencial.
R4. Só grava `~/.specialist-agent/privado.json` (`{ "versao": 1, "url": "<url>" }`) se o `catalog.json` da raiz passar em R9 a R12. Arquivo ausente, de mais de 5 MB (tamanho em bytes), JSON ruim ou com problema: mostra até 5 problemas, apaga a pasta nova, não grava nada e sai com 1. Passou: mostra o número de itens e de packs e sai com 0.
R5. Um catálogo privado por vez: com `privado.json` presente, `adicionar` sai com 1 e manda rodar `remover`.
R6. `privado atualizar` faz `git pull --ff-only` na pasta e confere de novo. Sem acesso, usa a cópia e avisa (`nucleo/cli-pro.md` R7). Se o catálogo puxado não passa, mostra os problemas e sai com 1. Sem catálogo configurado, sai com 1.
R7. `privado remover` pergunta "Continuar? [s/N]" (`--sim` pula), apaga `privado.json` e a pasta `privado/` e sai com 0. Não desinstala nada: o que veio dele fica no computador, sem ligação com o catálogo.
R8. `privado` sem ação mostra o endereço, os números e os problemas, ou "Nenhum catálogo privado.", e sai com 0. Ação desconhecida: mensagem de uso e saída 1. Nenhum comando de `privado` faz pedido de rede além do `git`.

**Juntar ao público**
R9. A leitura não usa rede: lê `privado.json` e o `catalog.json` da pasta. Sem `privado.json`, ilegível ou sem a pasta: sem privado e sem erro. O arquivo privado só exige `versao` e pelo menos um item ou um pack. `categorias`, `tipos`, `ambientes`, `prerequisitos` e `temas` que faltam vêm do público; em chave igual vale o texto do público. Muda `nucleo/catalogo-validar-baixar.md` R3.
R10. A conferência (`catalogo-validar-baixar.md` R4 a R7 e R17) roda no catálogo já juntado. `deps`, `req.from` e `mods` de item ou pack privado aceitam id público: um pack pode misturar os dois ou ter só ids públicos. O público segue válido sozinho e nunca aponta para o privado.
R11. Id de item ou de pack privado que repete um do público ou do próprio privado, ou que começa por `sa-`, `pac-` ou `plug-` em qualquer caixa (`catalogo-formato.md` R6), deixa o catálogo privado inteiro de fora, com os ids na mensagem.
R12. Qualquer problema de R9 a R11 deixa o privado inteiro de fora e o público intacto. Os comandos de catálogo do terminal avisam numa linha amarela, com até 5 problemas; sem `privado.json`, não avisam nada.
R13. Cada item e pack privado ganha `privado: true`, e o valor do arquivo é ignorado. `seg`, `gh` e `official` do item e `house` do pack são descartados; `avancado`, `risco` e `rede` valem. Os privados vão ao fim de `itens` e `pacotes`; `site`, `atualizadoEm` e `limiteEstrelas` são do público. O `~/.specialist-agent/catalog.json` nunca recebe o privado. Muda `nucleo/catalogo-formato.md` R4.

**Terminal e conector MCP**
R14. `loadCliCatalog` devolve o catálogo juntado e `privado` (`itens`, `packs`, `problemas`). `catalogo`, `combos`, `instalar`, `abrir`, `link` e o conector passam a ver os privados. `--atualizar` baixa só o público e junta de novo. O conector lê ao iniciar: privado novo só vale depois de reiniciá-lo.
R15. `catalogo` e `combos` mostram "privado" no item e no pack, na lista e no detalhe, e nunca "Verificado". No conector, `private: true` nos cartões de `search_catalog` e `get_item` e nos packs de `list_packs`; `security` fica `null`. Muda a tabela de ferramentas de `nucleo/conector-mcp.md` (campos de `search_catalog`, `get_item` e `list_packs`). Sem `seg`, o item privado não ganha o rótulo de `planejado/seguranca-fase-2.md` R13.
R16. `isNew` é falso para item privado: `catalogo` não o esconde sem `--todos` (`nucleo/cli-comandos.md` R7) nem o marca como novo. O aviso de projetos novos do plano não o cita (`nucleo/plano-de-instalacao.md` R22). No lugar, o plano traz "Itens privados, sem verificação do Specialist Agent: (os nomes). Confira o código antes de instalar." A janela recebe o aviso do núcleo e só põe o texto no idioma dela (`apps/gerenciador/src/interface/src/features/plan/planWarnings.ts:6`).
R17. `combos <pack>` imprime o código `SA-` só com os ids públicos e diz quantos privados ficaram de fora. Pack só de privados não imprime código.

**Gerenciador**
R18. O agente lê o privado (R9 a R13) ao ligar, em cada rodada de `refreshRemote` e na chamada `scan`, e junta ao público atual. Catálogo público novo é juntado de novo antes do evento `catalog`. Se o conteúdo mudou, manda o evento `catalog`. `boot` traz `privado`; com problemas, o agente registra no log. Ele não roda `git`, não grava `privado.json` e não grava `catalog.json`. Muda `gerenciador/catalogo-e-feed.md` R1, R2 e R6.
R19. A janela mostra "Privado" nos cartões de Descobrir e de Packs e na gaveta. Item privado não tem seção de segurança (`gerenciador/gaveta-e-midia.md` R12) nem a marca "novo" (`gerenciador/tela-descobrir.md` R13 e R14), e o plano traz o aviso de R16.
R20. Instalar item ou pack privado segue o caminho de sempre: plano e chave da janela (`gerenciador/confirmacao-na-janela.md` R1 a R3). Pedido do terminal ou do conector com id privado vira pedido pendente (R16 de lá). Pack misto vai num plano só.
R21. O retrato do computador que vai para o Drive deixa de fora o que está ligado a item privado: nome e id não saem do computador. Muda `gerenciador/conta-google.md` R7.

## Arquivos

- `packages/core/src/catalogo-privado.ts` (novo) — `validarUrlPrivada` (R1) e `juntarPrivado`: dicionários, conferência, ids, `privado: true` e descartes (R9 a R13)
- `packages/core/src/node/privado.ts` (novo) — lê `privado.json` e `catalog.json` da pasta, com o limite de 5 MB (R4, R9)
- `packages/core/src/catalog.ts:201` — `isNew` falso para privado (R16); `packages/core/src/plan.ts:160` — aviso de itens privados
- `packages/cli/src/commands/privado.ts` (novo); `packages/cli/src/args.ts:9`, `:11`, `:78` e `packages/cli/src/run.ts:76` — comando, apelido `private` e opção `sim` (R1 a R8)
- `packages/cli/src/pro/repo.ts:46` — extrair `syncGit(url, dir, env)`; `syncProRepo` chama com o endereço de `:56` e não muda. A pasta vem por parâmetro, porque `PRO_DIR` (`:20`) usa a pasta real
- `packages/cli/src/context.ts:47`, `:55` — `loadCliCatalog` e `getCatalog` juntam (R14)
- `packages/cli/src/commands/catalogo.ts:41`, `packages/cli/src/commands/item-lines.ts:10`, `packages/cli/src/commands/combos.ts:46` — marca, `--todos` e código sem privados (R15 a R17); `packages/cli/src/mcp/tools.ts:53` — `private` (R15)
- `apps/gerenciador/src/agente/controller.ts:60`, `:179`; `apps/gerenciador/src/agente/catalog.ts:25`; `apps/gerenciador/src/agente/rpc.ts:101`, `:119` — leitura, nova junção, `boot` e `scan` (R18)
- `apps/gerenciador/src/agente/account/snapshot.ts:8` — `installedMap` sem privados (R21)
- `apps/gerenciador/src/interface/src/lib/catalog.ts:55`, `apps/gerenciador/src/interface/src/features/discover/DiscoverScreen.tsx:43`, `apps/gerenciador/src/interface/src/features/packs/PacksScreen.tsx:24`, `packages/core/src/plan.ts:175` — marca e aviso (R19)

## Testes

- **Apontar:** `packages/cli/test/privado.test.ts` (novo) — endereços recusados sem chamar o Git (`http`, `ssh`, `git@`, `u:p@`, `?token=`, `#x`); sem Git e sem terminal sem `--sim`; com um repositório Git local feito no teste e pasta de usuário falsa: `adicionar` grava, catálogo inválido apaga a pasta e não grava, segundo `adicionar` recusa, `atualizar` sem acesso usa a cópia, `remover` apaga e não desinstala; `fetch` trocado por um que falha não muda nada (R1 a R8).
- **Juntar:** `packages/core/test/catalogo-privado.test.ts` (novo) — privado só com packs de ids públicos; pack misto; `deps` para item público; id repetido, id `sa-`, `tipo` desconhecido e arquivo de 5 MB deixam o privado de fora com o público igual; `privado: true`, `seg` e `gh` descartados, `risco` mantido; `catalog.json` do cache sem privado (R9 a R13).
- **Terminal e conector:** `packages/cli/test/privado.test.ts` — `catalogo` lista privado sem `--todos`; `private: true` e `security: null` em `search_catalog`, `get_item` e `list_packs`; aviso do plano; `combos` imprime o código sem privados (R14 a R17).
- **Gerenciador:** `apps/gerenciador/tests/agente/privado.test.ts` (novo) — lê ao ligar, em `scan` e junta de novo com catálogo público novo, sem git e sem gravar; `install` sem chave dá 403 e guarda o pedido; `installedMap` sem privado (R18, R20, R21). `apps/gerenciador/tests/interface/privado.test.tsx` (novo) — marca "Privado", sem selo e sem "novo" (R19).

## Falhas conhecidas

- `syncProRepo` só monta endereço do `github.com` (`packages/cli/src/pro/repo.ts:56`) e `PRO_DIR` usa a pasta real do usuário (`:20`).
- `validateCatalog` exige `categorias`, `tipos`, `ambientes` e `prerequisitos` (`packages/core/src/catalog.ts:58`) e que `deps` e `mods` existam no mesmo arquivo (`:85`, `:95`): um catálogo privado de hoje não tem pack misto.
- `isNew` usa `gh.estrelas`, que é 0 sem checagem: item privado sairia escondido do `catalogo` e marcado como novo (`packages/core/src/catalog.ts:201`, `packages/cli/src/commands/catalogo.ts:41`, `apps/gerenciador/src/interface/src/lib/catalog.ts:55`).
- O passo de instalação do terminal roda `git` sem `GIT_TERMINAL_PROMPT=0` (`packages/cli/src/install/execute.ts:94`): o Git pode pedir senha no terminal. O gerenciador roda com `GIT_TERMINAL_PROMPT=0` e `GCM_INTERACTIVE=never` (`apps/gerenciador/src/agente/exec.ts:121`): um `repo` ou `skilldir` privado só instala com a credencial já guardada, senão o passo falha.
- O retrato do computador manda nome e id de tudo o que está ligado a um item do catálogo (`apps/gerenciador/src/agente/account/snapshot.ts:11-12`).
- `combos` imprime o código com todos os `mods` (`packages/cli/src/commands/combos.ts:46`); id que o catálogo de outra pessoa não tem é descartado por quem lê (`packages/core/src/resolve.ts:41`).
- O conector lê o catálogo uma vez, ao iniciar (`packages/cli/src/mcp/server.ts:63`).
- suspeita: item privado com o mesmo `repo` de um público deixa as duas ligações ambíguas e a coisa instalada perde o `itemId`, porque `one` só aceita resposta única (`apps/gerenciador/src/agente/catalog.ts:125`, `:136`; `escanear-instalados.md` R9).
- suspeita: `git pull --ff-only` num clone raso falha se o histórico remoto for reescrito, e o comando segue com a cópia velha, só com aviso (`packages/cli/src/pro/repo.ts:52-53`).
- A construção é em duas entregas: primeiro R1 a R17 (terminal, conferência e conector), depois R18 a R21 (gerenciador). Até a segunda, `open_in_app` devolve `unknown` para id privado, porque o agente não o conhece (`apps/gerenciador/src/agente/controller.ts:161`).
- Fora desta spec: a tela de Ajustes para adicionar, atualizar e remover o catálogo privado (sem spec dona ainda).
- Fora desta spec: mais de um catálogo privado e atualização automática pelo agente (sem spec dona ainda).
- Fora desta spec: endereço `ssh` (`git@host:dono/repo.git`), porque a senha da chave trava sem terminal com `GIT_TERMINAL_PROMPT=0` (sem spec dona ainda).
- Fora desta spec: checagem de segurança local dos itens privados (`planejado/analisar-item-de-fora.md`).
- Fora desta spec: o conselheiro sugerir itens privados (`planejado/conselheiro.md`).
