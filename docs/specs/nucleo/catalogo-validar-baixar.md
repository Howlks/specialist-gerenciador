# Catálogo: validar, normalizar, carregar e baixar

> Estado: pronto · Área: núcleo

## O que faz

Confere o formato do catálogo, completa os campos opcionais, escolhe entre o catálogo do pacote e a cópia baixada, e baixa um catálogo novo quando a pessoa pede no terminal. `packages/core/src/catalog.ts` não importa nada do Node; ler e gravar no disco fica em `packages/core/src/node/catalog.ts`. O gerenciador carrega e baixa por conta própria: veja `gerenciador/catalogo-e-feed.md`.

## Regras

R1. `validateCatalog` devolve a lista de problemas; lista vazia quer dizer catálogo válido.
R2. `versao` ausente ou que não é número é recusada; `versao` maior que 1 é recusada com a mensagem "Atualize o specialist-agent".
R3. Problema no topo para a validação ali, antes dos itens: `versao` (R2), falta de `categorias`, `tipos`, `ambientes` ou `prerequisitos` como objeto, `limiteEstrelas` presente que não é número, `itens` ausente ou vazia, `pacotes` ausente.
R4. Cada item: id válido e único, nome, repo `dono/nome`, `kind` em `tipos`, `env` não vazio e conhecido, `deps`/`need`/`cats` como lista de textos, `os`/`req`/`gh` como objeto quando existem, `i` válido para o tipo.
R5. `repo` e `skilldir` exigem `url` https e `dir` só com letras, números, ponto, hífen e sublinhado, diferente de `.` e `..`. Em `repo`, `all` é lista de textos quando existe.
R6. `deps` e `req.from` precisam apontar para itens que existem.
R7. Cada pack: id válido e único, nome, `mods` não vazio com ids que existem, `tema` em `temas` quando `temas` existe.
R8. `normalizeCatalog` preenche: `limiteEstrelas` 500, `os` tudo 1, `deps`, `need`, `cats` vazios, `req` vazio, `gh` zerado.
R9. `loadCatalog` usa o catálogo do pacote. O cache `~/.specialist-agent/catalog.json` só entra quando o `atualizadoEm` dele é maior ou igual.
R10. Cache com defeito é ignorado e o terminal avisa (`cacheProblem`).
R11. No terminal, o download só acontece com `--atualizar` (ou `--update`). O endereço é `SPECIALIST_CATALOG_URL` ou `<site>/catalog.json`, sem barra dobrada. `catalogUrl` não exige https: a recusa fica em `downloadCatalog`.
R12. `downloadCatalog` recusa endereço que não é https antes de conectar, espera até 15 s, recusa resposta que não é `ok`, recusa `res.url` fora do https e recusa texto acima de 5 MB.
R13. O catálogo baixado passa pela mesma validação antes de ser usado. `saveCache` grava num temporário e troca de nome.
R14. Falha no download não interrompe: o terminal avisa, mostra até 5 problemas da validação e segue com o catálogo que já tem.
R15. `matchesSearch` exige todas as palavras, sem acento; se não achar, tenta a busca com erro de digitação de `filtros.ts`.
R16. `resolveChoice` aceita id, rótulo ou apelido (`programa`, `conector`, `pc`...), sem acento e com plural simples.
R17. Os outros jeitos de instalar: `cmd` é lista não vazia de textos não vazios; `one` aceita `win` e `mac` como texto ou ausentes; `open` aceita `win` e `mac` http ou https, e `msg` como texto; `info` exige `msg` não vazia; `pip` exige `dir` como em R5 e `pkgs` não vazio. `t` fora da lista é recusado.
R18. Sem endereço (sem `SPECIALIST_CATALOG_URL` e sem `site`), o terminal avisa e segue sem baixar.
R19. Com `--atualizar`, o catálogo baixado e válido é usado e gravado no cache mesmo quando o `atualizadoEm` dele é menor que o do pacote. Na execução seguinte, R9 volta ao do pacote.

## Arquivos

- `packages/core/src/catalog.ts:40` — `checkInstall` (jeitos de instalar)
- `packages/core/src/catalog.ts:65` — `validateCatalog`
- `packages/core/src/catalog.ts:120` — `normalizeCatalog`
- `packages/core/src/catalog.ts:157` — `catalogUrl`
- `packages/core/src/catalog.ts:165` — `downloadCatalog`
- `packages/core/src/node/catalog.ts:23` — `loadCatalog`
- `packages/core/src/node/catalog.ts:40` — `saveCache`
- `packages/cli/src/context.ts:55` — `getCatalog` (`--atualizar`)
- `packages/cli/src/args.ts:37` — `--atualizar` e `--update`

## Testes

- `packages/core/test/core.test.ts:281` — validação (pasta `..`, repo sem https, tipo desconhecido, versão nova, dependência e combo com item que falta, id repetido), `catalogUrl`, download aceito e recusado (http, não JSON, redirecionamento para http, erro do servidor), cache mais novo, mais velho e quebrado.
- `packages/core/test/core.test.ts:61-69` — `resolveChoice` e `matchesSearch`.
- Sem teste: o limite de 15 s, o de 5 MB, R17, R18, R19 e o gate de `--atualizar`. Nenhum teste prova que a validação roda no navegador.

## Falhas conhecidas

- O catálogo baixado não tem hash nem assinatura: quem controla `SPECIALIST_CATALOG_URL` ou o site troca os comandos de instalação (`packages/core/src/catalog.ts:165`).
- O limite de 5 MB conta caracteres (`text.length`), não bytes, e só depois de ler o corpo inteiro: um arquivo enorme vai todo para a memória antes da recusa (`packages/core/src/catalog.ts:167-168`).
- A recusa do redirecionamento olha `res.url` depois que o `fetch` já seguiu o redirecionamento: a requisição http já foi feita. `res.url` vazio passa (`packages/core/src/catalog.ts:161`, `:166`).
- O gerenciador não usa `downloadCatalog`: `refreshCatalog` não confere https, tamanho nem redirecionamento e ignora `SPECIALIST_CATALOG_URL`. As falhas dele estão em `gerenciador/catalogo-e-feed.md` (`apps/gerenciador/src/agente/catalog.ts:41-55`).
- O terminal e o gerenciador desempatam o cache de jeitos diferentes: o terminal compara `atualizadoEm` como texto e fica com o cache no empate (`packages/core/src/node/catalog.ts:29`); o gerenciador compara datas e fica com o do pacote (`apps/gerenciador/src/agente/catalog.ts:30`).
- A validação do núcleo aceita `one` sem `win` e sem `mac`; a do build exige os dois como texto, mas aceita texto vazio (`scripts/validar.mjs:11`).
