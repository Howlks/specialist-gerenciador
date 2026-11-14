# Validação do catálogo

> Estado: pronto · Área: operação

## O que faz

`node scripts/validar.mjs` confere se `data/catalogo.json` está consistente antes de gerar o site. É o primeiro passo de `npm test` e roda dentro de `dados.mjs`. É mais rígida que a validação do núcleo.

## Regras

R1. Item, campos obrigatórios: `id`, `name`, `repo`, `kind`, `cats`, `env`, `sub`, `what`, `lvl`, `i`, `run`.
R2. Id de item e de pack: `^[a-z0-9][a-z0-9._-]{0,63}$`, único, e nunca começando com `sa-`, `pac-` ou `plug-`.
R3. `repo` no formato `dono/nome`. `kind`, `cats`, `env` e `need` precisam existir nas listas do topo.
R4. Todo repositório precisa ter entrada em `data/estatisticas.json`.
R5. Cada pré-requisito precisa de explicação em `prerequisitosInfo`, em português e em inglês.
R6. `poderes` e `en.poderes`: de 2 a 4 frases, até 120 caracteres cada.
R7. Instalação por tipo: `cmd` com lista não vazia; `one` com `win` e `mac` em texto; `open` com alguma página https; `info` com mensagem; `pip` com `dir` e `pkgs`; `repo` e `skilldir` com `url` https e `dir`.
R8. `deps` e `req.from` apontam para itens que existem.
R9. Uso avançado: `avancado` só pode ser 1; `risco` é obrigatório, de 20 a 500 caracteres, com `en.risco`; `rede` só em item, com `en.rede`. `risco` ou `rede` sem `avancado` é erro.
R10. Vídeos: de 1 a 6; `url` do YouTube ou do Instagram; `titulo`, `criador`, `canal` do mesmo serviço, `verificado` (AAAA-MM-DD); `idioma` `pt` ou `en`; sem repetir. O campo antigo `video` é erro.
R11. Prévia: `antes` e `depois` diferentes, em `/previas/<id>/`, até 400 KB, com `alt` e `altEn` (10 a 300); `tarefa` e `tarefaEn`; `clipe` opcional até 3 MB e 20 s; `credito` com autor e licença da lista; imagem de terceiros exige `fonte` https. O arquivo precisa existir em `apps/web/public`.
R12. Filtros: `usos` e `alvos` com valores da lista, sem repetir; `acesso` da lista; `offline` 0 ou 1; `disco` de 0,1 a 2000 GB.
R13. Pack: `name`, `goal`, `mods` não vazio com itens que existem, `tema` conhecido, sem `rede`.
R14. Erro: imprime a lista e sai com 1. Sucesso: imprime a contagem de projetos e packs.

## Arquivos

- `scripts/validar.mjs:149` — `validarCatalogo`
- `scripts/validar.mjs:24` — `validarId`; `:33` — `validarAvancado`
- `scripts/validar.mjs:66` — `validarPrevia`; `:108` — `validarVideos`; `:134` — `validarFiltros`
- `packages/core/src/catalog.ts:53` — validação do núcleo (formato mínimo)

## Testes

- `apps/web/test/dados.test.ts` — regras de validação
- `npm test` roda o script sobre o catálogo real

## Falhas conhecidas

- `one` aceita `win` ou `mac` como texto vazio. O item `radare2` tem `win` vazio: no Windows ele vira "sem comando" (`scripts/validar.mjs:11`).
- A validação não confere se os comandos fixam versão, nem se o `repo` ainda pertence ao mesmo dono.
- Existem duas validações com regras diferentes (esta e a do núcleo). Um catálogo baixado passa só pela do núcleo.
