# Validação do catálogo

> Estado: pronto · Área: operação

## O que faz

`node scripts/validar.mjs` confere se `data/catalogo.json` está consistente antes de gerar o site. É o primeiro passo de `npm test` e roda dentro de `dados.mjs`. Cobra regras de conteúdo (vídeos, prévia, avisos, filtros) que o núcleo não cobra, mas não cobra tudo o que o núcleo cobra.

## Regras

R1. Item, campos obrigatórios: `id`, `name`, `repo`, `kind`, `cats`, `env`, `sub`, `what`, `lvl`, `i`, `run`. Ausente ou texto vazio é erro.
R2. Id de item e de pack: `^[a-z0-9][a-z0-9._-]{0,63}$`, único, e nunca começando com `sa-`, `pac-` ou `plug-` (em qualquer caixa).
R3. `repo` no formato `dono/nome`. `kind`, `cats`, `env` e `need` precisam existir nas listas do topo (`tipos`, `categorias`, `ambientes`, `prerequisitos`).
R4. Todo repositório precisa ter entrada em `data/estatisticas.json`.
R5. Cada pré-requisito precisa de explicação em `prerequisitosInfo`. A explicação em `en.prerequisitosInfo` só é cobrada quando o catálogo tem `en.prerequisitos`.
R6. `poderes` e `en.poderes`: de 2 a 4 frases, até 120 caracteres cada.
R7. Instalação por tipo: `cmd` com lista não vazia; `one` com `win` e `mac` em texto; `open` com alguma página https; `info` com mensagem; `pip` com `dir` e `pkgs` em texto; `repo` e `skilldir` com `url` https e `dir` em texto.
R8. `deps` e `req.from` apontam para itens que existem.
R9. Uso avançado (item e pack): `avancado` só pode ser `1` ou `true`; `risco` é obrigatório, de 20 a 500 caracteres, com `en.risco`; `rede` só em item, com `en.rede`, também de 20 a 500. `risco` ou `rede` sem `avancado` é erro.
R10. Vídeos (item e pack): de 1 a 6; `url` do YouTube ou do Instagram; `titulo` e `criador` de até 200 caracteres; `canal` do mesmo serviço; `verificado` (AAAA-MM-DD); `idioma` `pt` ou `en`; sem repetir nem chave desconhecida. O campo antigo `video` no item é erro.
R11. Prévia (item e pack): só as chaves `antes`, `depois`, `tarefa`, `tarefaEn`, `clipe` e `credito`. `antes` e `depois` diferentes, imagem webp, avif, png ou jpg em `/previas/<pasta>/<arquivo>`, onde pasta e arquivo seguem o formato de id (a pasta não precisa ser o id do item); até 400 KB; `antes`, `depois` e `clipe` com `alt` e `altEn` (10 a 300); `tarefa` e `tarefaEn` (20 a 500); `clipe` opcional, mp4 ou webm até 3 MB, com `segundos` inteiro de 1 a 20; `credito.autor` de até 120 caracteres e `credito.licenca` da lista; licença diferente de `proprio` exige `fonte` https. O arquivo precisa existir em `apps/web/public`.
R12. Filtros: `usos` e `alvos` em lista não vazia, sem repetir, com valores de `packages/core/src/filtros.ts`; `acesso` da lista de lá; `offline` 0, 1, `true` ou `false`; `disco` número maior que 0 e até 2000 (GB).
R13. Pack: `name`, `goal`, `mods` não vazio com itens que existem, `tema` conhecido (quando o catálogo tem `temas`), sem `rede`.
R14. Erro: imprime a lista e sai com 1. Sucesso: imprime a contagem de projetos e packs.

## Arquivos

- `scripts/validar.mjs:149` — `validarCatalogo`
- `scripts/validar.mjs:24` — `validarId`; `:33` — `validarAvancado`
- `scripts/validar.mjs:66` — `validarPrevia`; `:108` — `validarVideos`; `:134` — `validarFiltros`
- `packages/core/src/filtros.ts` — listas `USOS`, `ALVOS` e `ACESSOS`
- `scripts/dados.mjs:38` — roda a validação no build dos dados
- `packages/core/src/catalog.ts:53` — validação do núcleo (formato mínimo)

## Testes

- `apps/web/test/dados.test.ts` — catálogo inconsistente para o build, uso avançado, ids e filtros
- `apps/web/test/midia.test.tsx` — prévia (`:29-46`), vídeos e campo `video` antigo, e o catálogo inteiro passando nas regras (`:133-137`)
- `npm test` roda o script sobre o catálogo real

## Falhas conhecidas

- `one` aceita `win` ou `mac` como texto vazio (`scripts/validar.mjs:11`). Os itens `claude-squad`, `aoe`, `radare2` e `binwalk` têm `win` vazio (`data/catalogo.json:3218`, `:3269`, `:6770`, `:7437`): no Windows eles viram "sem comando".
- Sem o bloco `en.prerequisitos`, um pré-requisito sem explicação em inglês passa (`scripts/validar.mjs:155`). Hoje o bloco existe no catálogo.
- A duração real do clipe não é medida: vale o `segundos` declarado (`scripts/validar.mjs:87-88`).
- Catálogo sem `itens`, `pacotes` ou `tipos` derruba o script com exceção em vez de listar o erro (`scripts/validar.mjs:157`, `:164`, `:185`).
- A validação não confere se os comandos fixam versão, nem se o `repo` ainda pertence ao mesmo dono.
- Existem duas validações com regras diferentes (esta e a do núcleo). Só o núcleo cobra `dir` seguro e `pkgs` não vazio em pip/repo/skilldir, `env` não vazio, `versao` e o tipo de `limiteEstrelas` (`packages/core/src/catalog.ts:42-46`, `:56-61`, `:77`). Um catálogo baixado passa só pela do núcleo.
