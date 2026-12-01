# Instalar pela web

> Estado: planejado · Área: site, operação e núcleo

## O que faz

Deixa a pessoa pôr skills, plugins e conectores na IA dela pelo site, sem o gerenciador. O site pergunta a IA uma vez e mostra o caminho que ela aceita: comando, link ou `.zip`. O marketplace e os `.zip` saem fixados no commit analisado.
O gerenciador entra como uma das IAs da lista e continua sendo o caminho completo (atualizar, desligar, voltar versão, medir contexto).
O conector MCP hospedado tem spec própria: `planejado/conector-hospedado.md`.

## Regras

**O marketplace gerado**

R1. `scripts/dados.mjs` também grava `.claude-plugin/marketplace.json`, gerado só do catálogo público (o mesmo de `catalog/catalog.json`), sem rede: o topo e o plugin da casa como em `nucleo/plugin-e-marketplace.md` R1 e R11; depois, em ordem de `id`, uma entrada por item ofertável (R15) que tem `plugin` (R12), com `name` igual a `plugin.nome`, `description` igual a `sub` (com um espaço e `[Selo: atenção]` no fim quando o nível efetivo é `atencao`) e `source` `{ source: "github", repo: <repo>, sha: <seg.commit> }` quando `plugin.pasta` é `''`, ou `{ source: "git-subdir", url: <repo>, path: <plugin.pasta>, sha: <seg.commit> }`. O mesmo catálogo dá o mesmo arquivo, byte a byte.
R3. O job `validar` de `.github/workflows/validar.yml` roda `claude plugin validate` sobre `.claude-plugin/marketplace.json`, com `@anthropic-ai/claude-code` por `npx`, em versão exata publicada há pelo menos 7 dias. Erro na validação reprova o job. O mesmo passo valida um marketplace de exemplo com `sha` de 12 hex e reprova o job se ele passar: a versão fixada tem de conhecer o `sha`.

**Um caminho por IA**

R4. A IA fica no campo novo `ia` de `specialist-agent-v1`: `gerenciador`, `claude` (o Claude Code, o mesmo id do controlador), `claude-web` (o chat do Claude), `cursor` ou `vscode`; outro valor vira `''` na leitura. Com `ia` vazio, o site pergunta a IA antes de mostrar o caminho; com `ia` preenchido, mostra o caminho direto, com "Trocar IA", e a escolha continua depois de recarregar a página. Vale a primeira linha da tabela que casa com a IA e o item. Em pack e no Meu setup vale item a item, com o `marketplace add` uma vez só, no topo, e os itens sem caminho juntos no fim. O site lê o índice dos `.zip` em `/skills/index.json` (R6); sem o índice, nenhum item tem `.zip`.

| `ia` | Item | Caminho |
| --- | --- | --- |
| `gerenciador` | qualquer item, pack e Meu setup | o botão "Instalar" de `site/um-clique.md` (R16) |
| `claude` | ofertável (R15) com `plugin` (R12), com `app.marketplaceAberto` (R17) | `claude plugin marketplace add Howlks/specialist-gerenciador` e um `claude plugin install <plugin.nome>@specialist-agent` |
| `claude` | `plugin`, `mod`, `skill` ou `mcp` com `ccpc` em `env` e `i.t` `cmd` | os comandos de `i.c`, na ordem |
| `claude-web` | `chat` igual a `builtin`; ou `chat` em `env` e `.zip` no índice (R6) | "Já vem no Claude"; ou o link de cada `.zip` e os passos de envio |
| `cursor`, `vscode` | ofertável (R15) com o campo `mcp` (R14) | `cursor://anysphere.cursor-deeplink/mcp/install?name=<id>&config=<JSON do campo mcp em base64>`; `vscode:mcp/install?<JSON com name igual ao id e o campo mcp, codificado para URL>` |
| qualquer | o resto, e todo `app`, `lib` e `cli` | "Sem caminho nesta IA" e o caminho de hoje (gerenciador ou scripts) |

R5. Todo caminho mostra o texto inteiro antes do botão de copiar, abrir ou baixar: o comando, o endereço ou o nome do arquivo, sem `…` e sem corte por CSS. O `SeloSeguranca` do item fica ao lado. No link do Cursor e do VS Code aparecem também o `command` e os `args`, ou a `url`. O site só mostra o caminho; quem abre, copia ou envia é a pessoa, e nada muda no computador dela pelo site.
R6. O passo novo "Gerar os .zip de skill" de `.github/workflows/publicar-site.yml`, depois de `npm run build` e antes de publicar, roda `scripts/zip-skills.mjs`. Para cada pasta de `skills` (R13) de item ofertável (R15) com `gh.licenca` em `MIT`, `Apache-2.0`, `BSD-2-Clause`, `BSD-3-Clause` ou `CC-BY-4.0` e um arquivo de licença (`LICENSE*`, `LICENCE*` ou `COPYING*`) na raiz do repositório, busca o commit (`git fetch --depth 1 origin <seg.commit>`) e grava `apps/web/out/skills/<id>/<último trecho da pasta>-<12 primeiros hex>.zip`, com a pasta na raiz do `.zip`, sem o que `gerenciador/na-web.md` R3 tira, e com dois arquivos a mais dentro da pasta: `LICENSE-origem` (o arquivo de licença da raiz) e `AUTORIA-origem.txt` (o endereço do repositório, o commit e a licença). Cada arquivo passa por `varrerArquivo` (`scripts/seguranca-regras.mjs:211`). Fica sem `.zip` a pasta que não baixa, de item sem licença da lista ou sem o arquivo de licença, que tem arquivo acima de 307.200 bytes (o limite de leitura da varredura), que soma mais de 31.457.280 bytes (o limite de `gerenciador/na-web.md` R4) ou que tem achado acima de `info`. O passo grava `apps/web/out/skills/index.json` (`id`, `skill`, `arquivo`, `bytes`, `licenca`) e para a publicação se não conseguir.

**Dados novos e núcleo**

R12. Campo novo de item, opcional: `plugin`, com `nome` (o `name` do `.claude-plugin/plugin.json` do plugin) e `pasta` (a raiz do plugin, onde fica o `.claude-plugin/`, relativa à raiz de `repo`; `''` é a própria raiz). `scripts/validar.mjs` e `validateCatalog` recusam `nome` fora de `^[a-z0-9][a-z0-9-]*$`, igual a `specialist-agent` ou repetido no catálogo, e `pasta` com `..`, com `\` ou começando por `/`.
R13. Campo novo de item `skill` ou `plugin`, opcional: `skills`, a lista das pastas do repositório que têm `SKILL.md`, relativas à raiz. A validação recusa caminho vazio, com `..`, com `\`, começando por `/`, repetido no item ou com o mesmo último trecho de outro caminho do item.
R14. Campo novo de item `mcp`, opcional: `mcp`, com `{ command, args }` ou `{ url }` (só `https`) e nenhuma outra chave, para que valor de variável de ambiente nunca vá no link. Com `command` `npx`, `uvx` ou `bunx`, o pacote em `args` precisa de versão exata (`nome@1.2.3`); `@latest` ou sem versão é recusado, como em `planejado/seguranca-fase-2.md` R4.
R15. Ofertável é o item com `seg.commit` de 40 hex, nível efetivo diferente de `risco` (`seg.revisado.nivel` vale por cima de `seg.nivel`, como `nivelEfetivo` em `scripts/catalogo-publico.mjs:28`) e `isAdvancedItem(item, packs)` falso (`packages/core/src/catalog.ts:275`): item de uso avançado, que pede o aceite de `operacao/seguranca-do-catalogo.md` R14, não sai pela web e segue só pelo gerenciador. Fica ofertável o nível `atencao`, com o selo escrito na `description` da R1 e visível ao lado do caminho (R5). A regra de oferta, o gerador da R1 e a tabela da R4 ficam em `packages/core`, sem importar `node:*` nem `core/node/*`. O site, `scripts/dados.mjs` e o conector hospedado usam as mesmas funções.

**Gerenciador e liberação**

R16. `gerenciador` é um valor de `ia` só com `app.agente.url` válido (`site/um-clique.md` R1); sem agente publicado ele não aparece na lista e `ia` `gerenciador` lida do estado vira `''`. Com agente, é o primeiro da lista. Escolhido, o botão "Instalar" de item, pack e Meu setup abre o link `specialist-agent://` como hoje (`site/um-clique.md` R2 a R5, "Não abriu?" da R7), e o gerenciador confirma na janela (ou, sem janela aberta, no terminal). "Remover" fica como em `site/um-clique.md` R5 e aparece só com `gerenciador`. Nas outras IAs não há botão `specialist-agent://`: o caminho é o da tabela. `site/um-clique.md` R1, R2 e R12 mudam junto.
R17. `app.marketplaceAberto` em `data/config.json` (só `true` vale; vazio, ausente ou outro valor é `false`) liga a primeira linha de `claude` da tabela da R4. Desligado, o item com `plugin` cai na linha seguinte ou em "Sem caminho nesta IA", e `marketplace.json` (R1) é gerado e validado do mesmo jeito. Liga-se quando o repositório for público, porque `marketplace add Howlks/specialist-gerenciador` só funciona com ele aberto.

## Arquivos

- `scripts/dados.mjs:57` — grava também `.claude-plugin/marketplace.json` (R1)
- `data/catalogo.json`, `packages/core/src/types.ts:59`, `packages/core/src/catalog.ts:65` e `scripts/validar.mjs:149` — campos `plugin`, `skills` e `mcp` e a validação deles
- `data/config.json:51` e `apps/web/src/lib/config.ts:61` — `app.marketplaceAberto` (R17)
- novo: `packages/core/src/web-install.ts` — oferta, marketplace e caminho por IA
- `apps/web/src/lib/estado.ts:89` — campo `ia`; novo: `apps/web/src/features/app/InstalarNaIA.tsx` — escolha da IA e caminho; `apps/web/src/features/app/LinksApp.tsx:34` — botão `gerenciador` (R16)
- `.github/workflows/validar.yml:25` — passo `claude plugin validate`
- `.github/workflows/publicar-site.yml:46` e novo: `scripts/zip-skills.mjs` — `.zip` de skill e índice

## Testes

- `packages/cli/test/marketplace.test.ts` (muda) — R1: arquivo igual ao gerado do catálogo versionado, plugin da casa primeiro, toda outra entrada com fonte `github` ou `git-subdir` e `sha` de 40 hex, nenhum item fora da oferta, de uso avançado ou sem `plugin`, `atencao` com o selo na `description`, mesma saída em duas rodadas. A R3 se prova no passo do CI, com o exemplo de `sha` curto.
- `packages/core/test/web-install.test.ts` (novo) — R4 e R12 a R15: um item de exemplo por linha da tabela, pack e Meu setup com um `marketplace add` só, revisão `risco` por cima de selo `ok` e item de uso avançado com selo `ok` fora da oferta, a validação dos três campos e nenhum `node:` nos arquivos novos do núcleo.
- `apps/web/test/instalar-por-ia.test.tsx` (novo) — R4, R5, R16 e R17: pergunta com `ia` vazio, grava `ia` e relê depois de recarregar o estado, valor inválido vira `''`, `gerenciador` só com agente publicado e primeiro da lista, `marketplaceAberto` desligado sem a linha do marketplace, sem `/skills/index.json` nenhum `.zip`, texto inteiro e `SeloSeguranca` ao lado.
- `tests/test-zip-skills.mjs` (novo, na lista do `npm test`) — R6 sobre um repositório git local com um commit depois do analisado: o `.zip` sai do analisado, nome com 12 hex, pasta na raiz, exclusões, `LICENSE-origem` e `AUTORIA-origem.txt`, item sem licença da lista ou sem arquivo de licença sem `.zip`, item com duas pastas, arquivo acima do limite, achado `atencao` e `index.json`.

## Falhas conhecidas

- `.claude-plugin/marketplace.json:10-21` é escrito à mão, com um plugin só, e `packages/cli/test/marketplace.test.ts:18-23` exige `source` em `./plugins/`, pasta local e licença MIT em todo plugin. A R1 quebra esse teste; mudam junto `nucleo/plugin-e-marketplace.md` R1 e `operacao/pipeline-de-dados.md` R2 (saída só em `catalog/`) e R6 (o `.zip` leva arquivo de terceiros, de repositório com licença da lista).
- `seg.commit` tem 12 hex (`scripts/seguranca.mjs:199`), e o `sha` da fonte de plugin do Claude Code só aceita o commit inteiro, em 40 hex minúsculos: nada é ofertável antes da R1 de `planejado/seguranca-fase-2.md`. Ordem: fase 2 R1, esta spec, depois a parte de plugin da fase 2 R2; `operacao/seguranca-do-catalogo.md` R13 muda junto. A versão 2.1.29 do Claude Code não tem `sha` nem `git-subdir`: a fonte `github` só tem `repo` e `ref`, e o `ref` vai para `git clone --branch`, que não aceita commit (suspeita: lá o `sha` é descartado sem erro e o plugin vem do ramo padrão). A 2.1.325 tem os dois.
- O nome do plugin, o marketplace de origem e as pastas de skill só existem no texto de `i.c`: `antislop` instala `antislopui@antislopui` (`data/catalogo.json:645`), `ida-mcp` vem de outro repositório (`data/catalogo.json:6489`) e `phaser` usa `--skill '*'` no repositório do motor (`data/catalogo.json:6235`). `anthropic-skills` instala dois plugins (`data/catalogo.json:265`) e fica fora, porque `plugin` é um só. `nucleo/catalogo-formato.md` R4 muda com R12 a R14. Suspeita: quem já tem `claude-mem@thedotmack` (`data/catalogo.json:2460`) e instala pelo marketplace gerado fica com dois, o outro `claude-mem@specialist-agent`.
- Conector só como texto: `comfyui-mcp` roda `npx -y comfyui-mcp@latest` (`data/catalogo.json:597`), e `context7` (`data/catalogo.json:2569`), `unity-mcp`, `godot-ai` e `x64dbg-mcp` são `info`. Sem o campo `mcp` (R14), não há link do Cursor nem do VS Code.
- No site, "Instalar" abre `specialist-agent://` (`apps/web/src/features/app/LinksApp.tsx:34`) e só aparece com o agente publicado (`apps/web/src/features/gaveta/GavetaItem.tsx:88`); `limparEstado` não conhece `ia` (`apps/web/src/lib/estado.ts:89-102`); o export confere uma lista fechada, sem `skills/` (`apps/web/scripts/pos-build.mjs:32`). Mudam `site/um-clique.md` R1, R2 e R12 (R16), `site/estado-local.md` R1 e `site/rotas-e-exportacao.md` R3 e R9.
- `varrerArquivo` só lê instrução, código e configuração (`scripts/seguranca-regras.mjs:152-154`, `:180`): imagem, binário, `.tsx`, `.html`, código em `tests/` ou `examples/` e os outros `.md` fora de `skills/`, `agents/`, `commands/` e `.claude/` entrariam no `.zip` da R6 sem leitura, com o selo "analisado".
- A confirmar antes de construir: se `claude plugin validate` roda sem login; em que contas do Claude aparece o envio de skill em `.zip`; se o Cursor e o VS Code aceitam o link só com `command` e `args`, ou `url`.
- Fora desta spec: o conector MCP hospedado, o contador e a hospedagem, em `planejado/conector-hospedado.md`.
- Fora desta spec: marketplace por tema (`https://<site>/marketplaces/<tema>.json`), adiado: o mesmo plugin em dois marketplaces vira dois ids, e marketplace adicionado por URL não aceita fonte relativa. Ainda sem spec dona.
- Fora desta spec: Codex, Gemini CLI, OpenCode, Windsurf e ChatGPT como valores de `ia`, depois de confirmar o comando de cada um, em `planejado/gerenciar-cursor-e-codex.md` (Codex) e `planejado/mais-ias-e-manifesto.md` (os outros); e o caminho Personalizar > Plugins > Adicionar marketplace no Claude chat e desktop, que a conta sem esse menu não tem.
- Fora desta spec: o vocabulário de nomes de IA (`claude` é o Claude Code, `claude-web`, `cursor`, `codex`, `vscode`, `gemini-cli`, `opencode`, `windsurf`) fica documentado em `nucleo/controlador-adaptadores.md`; esta spec usa só `gerenciador`, `claude`, `claude-web`, `cursor` e `vscode`.
