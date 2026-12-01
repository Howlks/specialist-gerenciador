# Formato do catálogo

> Estado: pronto · Área: núcleo

## O que faz

Define o arquivo `catalog/catalog.json`, que o site, o gerenciador, o terminal e o conector MCP leem. A fonte editada à mão é `data/catalogo.json`; o build junta as estatísticas e o selo (veja `operacao/pipeline-de-dados.md`).

## Regras

R1. Topo do arquivo: `nome`, `site`, `versao` (hoje 1), `atualizadoEm`, `limiteEstrelas` (500), `categorias`, `tipos`, `ambientes`, `prerequisitos`, `prerequisitosInfo`, `temas`, `en`, `itens`, `pacotes`.
R2. Item, campos que a validação do núcleo exige: `id`, `name`, `repo` (`dono/nome`), `kind` (chave de `tipos`), `env` (lista não vazia de chaves de `ambientes`), `i` (jeito de instalar).
R3. Item, campos que só a validação do build exige: `cats`, `sub`, `what`, `lvl`, `run` (veja `operacao/validacao-do-catalogo.md`).
R4. Item, campos opcionais: `official`, `chat`, `ctx`, `note`, `models`, `poderes`, `videos`, `previa`, `detect`, `os`, `deps`, `need`, `req`, `usos`, `alvos`, `acesso`, `offline`, `disco`, `avancado`, `risco`, `rede`, `en`. O formato de `previa` (`antes`, `depois`, `tarefa`, `tarefaEn`, `clipe`, `credito`) e o de `videos` estão em `operacao/validacao-do-catalogo.md` (R10, R11).
R5. Campos que o build acrescenta: `gh` (`estrelas`, `contribuidores`, `apoio`, `licenca`, `push`, `criado`, `arquivado`, `linguagem`, `tamanho`) e `seg` (`nivel`, `verificadoEm`, `checks`, `achados`, `commit?`, `revisado?`).
R6. `id` de item e de pack segue `^[a-z0-9][a-z0-9._-]{0,63}$` nas duas validações. Só o build recusa id que começa com `sa-`, `pac-` ou `plug-`, em qualquer caixa (`scripts/validar.mjs:23-27`).
R7. `i.t` é um de: `cmd` (`c[]`), `one` (`win`, `mac`), `open` (`win`, `mac`, `msg`), `info` (`msg`), `pip` (`dir`, `pkgs`), `repo` (`url`, `dir`, `all[]`, `venv`, `pipLocal`, `msg`, `msgWin`, `msgMac`), `skilldir` (`url`, `dir`).
R8. `req`: `v` (VRAM mínima, GB), `r` (VRAM ideal), `ram`, `gpu` (`any`, `nvidia`, `nv+apple`), `cpu`, `cpuFast`, `from` (id de outro item).
R9. Pack: o núcleo exige `id` único, `name` e `mods[]` não vazio com ids de itens que existem; `tema`, quando vem, precisa ser chave de `temas` (`packages/core/src/catalog.ts:92-96`). O build exige também `goal`, recusa `tema` ausente ou desconhecido quando há `temas` e recusa `rede` (`scripts/validar.mjs:189-192`). Opcionais: `pitch`, `en`, `videos`, `previa`, `avancado`, `risco`; nenhuma validação exige `pitch` nem `en`.
R10. Uso avançado: `avancado: 1` liga o aviso; o build exige `risco` e só aceita `rede` em item. Os textos em inglês ficam em `en.risco` e `en.rede`.
R11. Item que só aparece em packs de uso avançado herda o aviso do pack. Item que também está num pack comum não herda. Pack comum com algum item de uso avançado também pede o aviso (`packHasAdvanced`, `packages/core/src/catalog.ts:256`).
R12. Números de hoje: 144 itens, 30 packs, 18 categorias, 7 tipos, 7 temas, 4 ambientes.
R13. `lvl` é texto livre: o build só exige que exista (`scripts/validar.mjs:18`). Hoje o catálogo usa `Fácil`, `Médio` e `Avançado`.

**O núcleo recusa**

R14. `versao` ausente ou maior que `SUPPORTED_VERSION` (1) (`packages/core/src/catalog.ts:56-57`).
R15. `dir` de `pip`, `repo` e `skilldir` fora de `^[A-Za-z0-9._-]+$` ou igual a `.` ou `..`; `url` de `repo` e `skilldir` sem https; página de `open` que não seja http ou https (`packages/core/src/catalog.ts:14-20, 38-46`).

**O que o build e o núcleo completam**

R16. O build preenche `os` (`win`, `mac`, `linux` em 1), `deps` e `need` vazios (`scripts/catalogo-publico.mjs:40-42`).
R17. O núcleo completa `limiteEstrelas` 500, `os`, `deps`, `need`, `cats`, `req` e `gh` zerado (`packages/core/src/catalog.ts:102-115`).
R18. Item com selo efetivo `risco` (o `seg.revisado.nivel` vale por cima de `seg.nivel`) e sem `avancado` ganha `avancado: 1`, `risco` e `en.risco` com texto fixo (`scripts/catalogo-publico.mjs:26-32`).
R19. O build tira os itens em `risco` dos packs comuns. Pack de uso avançado fica igual. Pack comum em que todos os itens estão em `risco` também fica igual (`scripts/catalogo-publico.mjs:57-62`).

## Arquivos

- `packages/core/src/types.ts:5` — tipos `InstallSpec`, `CatalogItem`, `Pack`, `Catalog`
- `packages/core/src/catalog.ts:65` — `validateCatalog`; `:120` — `normalizeCatalog`
- `packages/core/src/catalog.ts:263`, `:277`, `:284`, `:311` — `isAdvanced`, `packHasAdvanced`, `advancedPacksOf`, `isAdvancedItem`
- `scripts/validar.mjs:149` — validação do build
- `scripts/catalogo-publico.mjs:34` — `montarCatalogoPublico` (padrões, trava de risco)
- `data/catalogo.json` — fonte editada à mão
- `catalog/catalog.json` — arquivo público gerado
- `docs/CURADORIA.md` — guia de preenchimento para a curadoria

## Testes

- `packages/core/test/core.test.ts` — catálogo real carrega, uso avançado, `packHasAdvanced`
- `tests/test-seguranca.mjs` — todo item do catálogo público tem `seg`; item em risco sai do pack comum e a revisão o devolve

## Falhas conhecidas

- O campo `ctx` existe em 81 itens e nenhum código de `packages/core` ou `packages/cli` o lê.
- `seg.commit` é o commit varrido, não o que será instalado: o plano não o usa (`packages/core/src/plan.ts:118`).
- `docs/CURADORIA.md:87` lista 6 temas; o catálogo tem 7 (falta `reversa`).
- O núcleo não recusa id que começa com `sa-`, `pac-` ou `plug-` (`packages/core/src/catalog.ts:71`, `:92`). Num catálogo baixado, esse id é lido como código de setup pelo terminal e pelo conector MCP, e o item não é achado (`packages/core/src/resolve.ts:35`).
- Nenhuma validação limita os valores de `lvl` (`scripts/validar.mjs:18`). No site em inglês, valor sem `en.niveis` e sem chave `lvl.*` aparece como está, sem tradução (`apps/web/src/lib/i18n/traduzir.ts:86-92`).
- suspeita: pack comum em que todos os itens estão em `risco` sai do build sem mudança (`scripts/catalogo-publico.mjs:61`); só o aviso de `packHasAdvanced` protege quem instala.
