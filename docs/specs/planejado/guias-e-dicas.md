# Guias e dicas: como funciona, é seguro, como os grandes fazem

> Estado: planejado · Área: núcleo, gerenciador e site

## O que faz

Antes de instalar ou ligar, a pessoa lê em palavras simples o que o item é, como funciona, o que muda no computador dela e o que a verificação de segurança leu e não leu. O perfil do controlador ganha o mesmo no terminal. Esta spec só explica: escolher o que ligar para a tarefa é de `planejado/conselheiro.md`. É a primeira fatia de "guias e dicas": setups de referência, dicas do sistema e dicas da comunidade ficam em outras specs (veja "Falhas conhecidas").

## Regras

**Como funciona**
R1. `data/catalogo.json` ganha `tiposInfo`, um texto por chave de `tipos`, e `en.tiposInfo` com o mesmo em inglês, como o `prerequisitosInfo` (`scripts/validar.mjs:154-155`). O build recusa chave de `tipos` sem texto nos dois idiomas e `scripts/catalogo-publico.mjs:73` leva o campo ao catálogo público. Cada texto diz o que o tipo é e quando a IA o usa, sem número. Muda `nucleo/catalogo-formato.md` R1 e `operacao/validacao-do-catalogo.md` R5.
R2. A gaveta mostra o bloco "Como funciona" com `tiposInfo[kind]` no idioma da tela. Catálogo sem `tiposInfo`, ou sem a chave do `kind`, fica sem o bloco e sem erro.

**O que muda no computador**
R3. `guiaDoItem(item, { os, base, home })` (`packages/core/src/guia.ts`, novo, sem `node:*`) chama `itemSteps` (`packages/core/src/plan.ts:69`), o mesmo código do plano, e devolve `{ status, efeitos, disco, acesso, leu }`. Não lê disco, não usa rede e não executa nada. Passa `{TORCH}` como `torch`: quem escolhe é o plano.
R4. `efeitos` tem um efeito por passo, na ordem. `pasta` (`mkdir`; `git clone` com `unlessExists`: `caminho` e, no clone, `de`), `plugin` e `marketplace` (`claude plugin install` e `claude plugin marketplace add`: `nome`), `conector` (`claude mcp add`: `nome` por `nomeMcp` e `lancamento`, o texto depois de ` -- ` ou, nos `--transport`, a URL), `programa` (`npm install -g` ou `--global`, `uv tool install`, `uv pip install`: `cmd`), `instalador` (`exec` de `powershell` ou `bash`: a `linha` que baixa e roda), `pagina` (`open`: `url`), `manual` (`msg`, só com `status` `manual`: `texto`) e `comando` (qualquer outro `shell`: `cmd`). `uv venv` e `msg` fora do `manual` não geram efeito. Passo que nenhum caso reconhece vira `comando`: nunca some.
R5. `conector` e `comando` guardam o texto como o passo o tem (no Windows, com `cmd /c` antes do `npx`). A tela não esconde `@latest` nem a falta de versão; fixar a versão é de `planejado/seguranca-fase-2.md` R4.
R6. `status` `skip` dá `efeitos` vazio e a tela diz "sem versão para <sistema>" (`TXT.noOs`, `packages/core/src/plan.ts:41`). `status` `manual` faz a tela dizer que a instalação é feita pela pessoa.
R7. `disco` é o campo `disco` do item (GB, maior que 0), senão `null`. `acesso` é o campo `acesso` quando vale `conta`, `chave` ou `pago`, senão `null`.

**O que a verificação leu**
R8. `leu` é `null` sem `seg` (como `site/seguranca-e-selos.md` R1). Com `seg`, as camadas são as cinco de `planejado/seguranca-fase-2.md` R14, nesta ordem: `instalacao` (check `comandos`), `instrucoes` e `codigo` (as duas pelo check `conteudo`, que lê os dois), `pacotes` (só quando o plano do item roda pacote de `npx`, `bunx`, `pnpm dlx` ou `uvx`; senão a camada não entra) e `reputacao` (algum de `licenca`, `manutencao`, `popular`, `comunidade`). Cada uma é `leu` quando `ok` é verdadeiro ou falso e `nao-leu` quando é `null` ou falta; `pacotes` é `leu` com `seg` presente; `arquivos` é `seg.arquivos` (`planejado/seguranca-fase-2.md` R1) ou `null`; mais `nivel` (a revisão vence), `data` e `commit`.
R9. O bloco "O que foi lido" da seção Segurança (`planejado/varredura-de-todo-item.md` R11, que entra antes) ganha uma linha por camada de R8, "Não li o código deste item" quando `codigo` é `nao-leu` e uma lista fixa do que nenhuma leitura confere (injeção em linguagem natural, o que o script de um hook faz além dos padrões, segredo e o conteúdo de binário; `operacao/seguranca-do-catalogo.md`). O número de arquivos lidos, os grandes, o corte, os binários e o código de outras linguagens vêm de `seg.leitura`, não desta lista; sem `seg.leitura`, vale o número de `arquivos` quando existe. Não muda o selo nem as 8 verificações de `site/seguranca-e-selos.md` R7, e complementa o relatório de `planejado/seguranca-fase-2.md` R14. Muda `site/seguranca-e-selos.md` R5 e `gerenciador/gaveta-e-midia.md` R12.

**Telas**
R10. Site: a gaveta mostra "Como funciona" e "O que muda no seu computador" entre o veredito e os afiliados. O `os` é o do estado global (`site/gaveta-do-item.md` R18) e `base` é `~/SpecialistAgent`. "O que muda" some com o item em `have`. Muda `site/gaveta-do-item.md` R6.
R11. Gerenciador: `CatalogDetails` mostra os mesmos dois blocos entre o veredito do PC e "Como usar". "O que muda" só aparece com o item fora dos instalados. Muda `gerenciador/gaveta-e-midia.md` R10.
R12. Os blocos só informam: não ligam, não instalam e não gravam nada. Instalar segue o plano e a confirmação de `gerenciador/plano-e-uso-avancado.md` R19 e R20.
R13. Os textos novos (tipos, efeitos e camadas) existem em português e inglês no site e no gerenciador, nunca com "seguro", "safe" ou "secure" (`planejado/seguranca-fase-2.md` R15; o selo diz "analisado").

**Perfil, no terminal**
R14. `perfil <id> --explicar` (opção nova, `packages/cli/src/args.ts:82`) imprime e sai com 0 sem mudar nada, também sem `--simular`. A IA segue `--ia`. Com `--restaurar`, sem nome, ou com `fixar` ou `soltar`, é erro de uso. Perfil desconhecido dá o erro de `nucleo/controlador-perfis.md` R17. Muda `nucleo/controlador-perfis.md` R14 e a tabela de `nucleo/cli-comandos.md`.
R15. A saída tem cinco partes, nesta ordem. **O que é**: `nome` e `descricao`. **Como funciona**: texto fixo (liga o que combina, guarda o resto na biblioteca sem apagar nada, `perfil --restaurar` volta; `nucleo/controlador-perfis.md` R10 e R11). **O que muda**: as linhas Liga, Guarda, Ficam e a economia de `mostrarMudanca` (`packages/cli/src/commands/biblioteca.ts:16`). **Arquivos que mudam**: sem repetição, o `caminho` ou o `arquivo` da `alavanca` de cada item de `ligar` e `guardar` (quando tem) e a pasta da biblioteca. **Segurança do que liga** (R16).
R16. Para cada item de `ligar` com `catalogo`, vale o nível efetivo do catálogo (a revisão vence). A parte conta `ok`, `atencao`, `risco` e "sem análise" (sem `catalogo` ou sem `seg`) e lista os nomes de `atencao` e `risco`. O que já está ligado não entra.
R17. Sem catálogo carregado (`packages/cli/src/controlador.ts:13`), todo item conta como "sem análise", a saída diz que o catálogo não carregou e as outras quatro partes saem iguais.

## Arquivos

- `packages/core/src/guia.ts` (novo) — `guiaDoItem` (R3 a R8); `packages/core/src/plan.ts:69` — `itemSteps`, a fonte dos efeitos
- `packages/core/src/controlador/catalogo.ts:14` — `nomeMcp`, que passa a ser exportado (R4)
- `packages/core/src/controlador/explicar.ts` (novo) — arquivos que mudam e contagem de segurança (R15, R16); `packages/core/src/node/controlador/controlador.ts:202` — `planoPerfil`, base do novo `explicarPerfil`
- `packages/cli/src/commands/perfil.ts:36` e `packages/cli/src/args.ts:82` — `--explicar` (R14)
- `data/catalogo.json:23`, `scripts/validar.mjs:154`, `scripts/catalogo-publico.mjs:73` — `tiposInfo` (R1)
- `apps/web/src/lib/catalogo/tipos.ts:163` — `tiposInfo` no tipo; `apps/web/src/features/gaveta/GavetaItem.tsx:34` — blocos (R10); `apps/web/src/features/seguranca/SecaoSeguranca.tsx:33` — "O que leu" (R9); `apps/web/src/lib/i18n/textos/gaveta.ts` e `seguranca.ts` — textos
- `apps/gerenciador/src/interface/src/features/drawer/CatalogDetails.tsx:18` e `SecuritySection.tsx:14` — blocos (R11, R9); `apps/gerenciador/src/shared/catalog.ts` — tipo; `apps/gerenciador/src/interface/src/i18n/pt/base.ts` e `en/base.ts` — textos

## Testes

- **Efeitos:** `packages/core/test/guia.test.ts` (novo) — um item falso por efeito de R4 (`skilldir`, `repo` com `venv`, `claude plugin install` e `marketplace add`, `claude mcp add` com `npx` e com `--transport http`, `npm install -g`, `one` no Windows e no Mac, `open`, `info`, um `shell` desconhecido); `skip` sem versão; `disco` e `acesso`; `isomorfico.test.ts` segue passando (R3 a R7).
- **O que leu:** `packages/core/test/guia.test.ts` — `conteudo` nulo dá `nao-leu` em `instrucoes` e `codigo`, sem `seg` dá `leu: null`, `pacotes` só com `npx` ou `uvx` no plano, a revisão vence (R8).
- **Catálogo e textos:** `apps/web/test/dados.test.ts` — o build recusa `tipos` sem `tiposInfo` em pt ou en (R1). `apps/web/test/textos.test.ts` e `apps/gerenciador/tests/agente/textos.test.ts` — chaves nos dois idiomas e sem "seguro", "safe" nem "secure" (R13).
- **Telas:** `apps/web/test/componentes.test.tsx` — os blocos na gaveta, `os` trocando o texto, "O que muda" sumindo com `have`, catálogo sem `tiposInfo` (R2, R9, R10). `apps/gerenciador/tests/interface/app.test.tsx` — item instalado sem "O que muda"; nenhum clique no bloco chama o agente (R11, R12).
- **Perfil:** `packages/cli/test/controlador.test.ts` — `perfil video --explicar` na casa falsa traz as cinco partes e deixa a casa igual (`fotografar`); `--restaurar` junto sai com 1; sem catálogo, tudo "sem análise" (R14 a R17).

## Falhas conhecidas

- `conteudo` nulo aparece como "não se aplica", igual a uma verificação que não vale para o item: a pessoa não sabe que o código não foi lido. 82 dos 144 itens estão assim. `apps/web/src/features/seguranca/seguranca.ts:45`
- A varredura descarta quantos arquivos leu: `varrerRepo` devolve `arquivos` e o registro não o guarda. Até a fase 2, `arquivos` fica `null`. `scripts/seguranca.mjs:123`, `scripts/seguranca.mjs:199`
- Nenhum texto explica os tipos: `tipos` só traz o rótulo. `data/catalogo.json:23`
- O plano mostra o comando cru, sem dizer o que ele muda. `apps/gerenciador/src/interface/src/features/plan/PlanModal.tsx:19`
- Conectores rodam a versão mais nova do pacote a cada abertura: `comfyui-mcp`, `playwright-mcp` e `task-master` usam `npx ...@latest`. O guia só mostra a linha. `data/catalogo.json:597`, `data/catalogo.json:2734`, `data/catalogo.json:3080`
- O nível efetivo (a revisão vence) já existe em cinco cópias, e R8 acrescenta a sexta. `apps/web/src/features/seguranca/seguranca.ts:19`, `apps/gerenciador/src/interface/src/lib/catalog.ts:57`, `packages/core/src/filtros.ts:168`, `packages/cli/src/mcp/tools.ts:62`, `scripts/catalogo-publico.mjs:28`
- `nomeMcp` devolve `null` quando o `--` vem antes do nome e hoje não é exportado. `packages/core/src/controlador/catalogo.ts:14`
- Fora desta spec: dicas do sistema (a partir de `gerenciador/uso.md`; hoje só existe a dica de 3 itens sem uso, `gerenciador/tela-instalados.md` R18) e "dois itens que fazem a mesma coisa" (campo `equivale` curado e validado no build, mais a duplicata exata de `gerenciador/tela-instalados.md` R17). Spec dona: `dicas-do-sistema`.
- Fora desta spec: setups de referência ("como fulano configura a IA para web"): pack com campo `fonte` (autor, URL, data de conferência) e resumo escrito pela curadoria, só de fonte pública, sem copiar texto nem arquivo. Spec dona: `setups-de-referencia`.
- Fora desta spec: dicas da comunidade, moderadas: issue com rótulos `dica` e `aprovado`, lida pela Action como a vitrine (`operacao/vitrine-da-comunidade.md`), sem servidor e sem coleta. Spec dona: `dicas-da-comunidade`.
- Fora desta spec: a IA explicar o item na conversa (`get_item` e `install_plan` do conector com `guia`, partes de R3 a R8), depois do `recomendar` de `planejado/conselheiro.md` R4. Spec dona: `ia-explica-o-item`.
- Fora desta spec: perfil fora do terminal (tela de perfis no gerenciador com o mesmo texto de R15). Spec dona: `tela-de-perfis`.
- suspeita: o catálogo não guarda se o registro de pacotes respondeu (`SA_NO_NET=1` ou 15 s sem resposta, `operacao/seguranca-do-catalogo.md` R12), então `pacotes` vale `leu` com `seg` presente mesmo numa rodada que pulou os pacotes. `scripts/seguranca-regras.mjs:128`
