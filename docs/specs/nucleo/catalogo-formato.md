# Formato do catálogo

> Estado: pronto · Área: núcleo

## O que faz

Define o arquivo `catalog/catalog.json`, que o site, o gerenciador, o terminal e o conector MCP leem. A fonte editada à mão é `data/catalogo.json`; o build junta as estatísticas e o selo (veja `operacao/pipeline-de-dados.md`).

## Regras

R1. Topo do arquivo: `nome`, `site`, `versao` (hoje 1), `atualizadoEm`, `limiteEstrelas` (500), `categorias`, `tipos`, `ambientes`, `prerequisitos`, `prerequisitosInfo`, `temas`, `en`, `itens`, `pacotes`.
R2. Item, campos que a validação do núcleo exige: `id`, `name`, `repo` (`dono/nome`), `kind` (chave de `tipos`), `env` (lista não vazia de chaves de `ambientes`), `i` (jeito de instalar).
R3. Item, campos que só a validação do build exige: `cats`, `sub`, `what`, `lvl`, `run` (veja `operacao/validacao-do-catalogo.md`).
R4. Item, campos opcionais: `official`, `chat`, `ctx`, `note`, `models`, `poderes`, `videos`, `previa`, `detect`, `os`, `deps`, `need`, `req`, `usos`, `alvos`, `acesso`, `offline`, `disco`, `avancado`, `risco`, `rede`, `en`.
R5. Campos que o build acrescenta: `gh` (`estrelas`, `contribuidores`, `apoio`, `licenca`, `push`, `criado`, `arquivado`, `linguagem`, `tamanho`) e `seg` (`nivel`, `verificadoEm`, `checks`, `achados`, `commit?`, `revisado?`).
R6. `id` de item e de pack segue `^[a-z0-9][a-z0-9._-]{0,63}$`.
R7. `i.t` é um de: `cmd` (`c[]`), `one` (`win`, `mac`), `open` (`win`, `mac`, `msg`), `info` (`msg`), `pip` (`dir`, `pkgs`), `repo` (`url`, `dir`, `all[]`, `venv`, `pipLocal`, `msg`, `msgWin`, `msgMac`), `skilldir` (`url`, `dir`).
R8. `req`: `v` (VRAM mínima, GB), `r` (VRAM ideal), `ram`, `gpu` (`any`, `nvidia`, `nv+apple`), `cpu`, `cpuFast`, `from` (id de outro item).
R9. Pack: `id`, `name`, `goal`, `tema`, `pitch`, `mods[]`, `en`; opcionais `videos`, `previa`, `avancado`, `risco`. `rede` não vale em pack.
R10. Uso avançado: `avancado: 1` liga o aviso; `risco` é obrigatório; `rede` só em item. Os textos em inglês ficam em `en.risco` e `en.rede`.
R11. Item que só aparece em packs de uso avançado herda o aviso do pack. Item que também está num pack comum não herda.
R12. Números de hoje: 144 itens, 30 packs, 18 categorias, 7 tipos, 7 temas, 4 ambientes.

## Arquivos

- `packages/core/src/types.ts:5` — tipos `InstallSpec`, `CatalogItem`, `Pack`, `Catalog`
- `packages/core/src/catalog.ts:236` — `isAdvanced`, `advancedPacksOf`, `isAdvancedItem`
- `data/catalogo.json` — fonte editada à mão
- `catalog/catalog.json` — arquivo público gerado
- `docs/CURADORIA.md` — guia de preenchimento para a curadoria

## Testes

- `packages/core/test/core.test.ts` — catálogo real carrega, uso avançado
- `tests/test-seguranca.mjs` — todo item do catálogo público tem `seg`

## Falhas conhecidas

- O campo `ctx` existe em 81 itens e nenhum código de `packages/core` ou `packages/cli` o lê.
- `seg.commit` é o commit varrido, não o que será instalado: o plano não o usa (`packages/core/src/plan.ts:118`).
- `docs/CURADORIA.md:87` lista 6 temas; o catálogo tem 7 (falta `reversa`).
