# Catálogo: validar, normalizar, carregar e baixar

> Estado: pronto · Área: núcleo

## O que faz

Confere o formato do catálogo, completa os campos opcionais, escolhe entre o catálogo do pacote e a cópia baixada, e baixa um catálogo novo quando a pessoa pede. A validação roda no navegador e no Node.

## Regras

R1. `validateCatalog` devolve a lista de problemas; lista vazia quer dizer catálogo válido.
R2. `versao` maior que 1 é recusada com a mensagem "Atualize o specialist-agent".
R3. Faltando `categorias`, `tipos`, `ambientes`, `prerequisitos`, `itens` (não vazia) ou `pacotes`, a validação para ali.
R4. Cada item: id válido e único, nome, repo `dono/nome`, `kind` em `tipos`, `env` não vazio e conhecido, `deps`/`need`/`cats` como lista, `i` válido para o tipo.
R5. `repo` e `skilldir` exigem `url` https e `dir` só com letras, números, ponto, hífen e sublinhado, diferente de `.` e `..`.
R6. `deps` e `req.from` precisam apontar para itens que existem.
R7. Cada pack: id válido e único, nome, `mods` não vazio com ids que existem, `tema` em `temas` quando `temas` existe.
R8. `normalizeCatalog` preenche: `limiteEstrelas` 500, `os` tudo 1, `deps`, `need`, `cats` vazios, `req` vazio, `gh` zerado.
R9. `loadCatalog` usa o catálogo do pacote. O cache `~/.specialist-agent/catalog.json` só entra quando o `atualizadoEm` dele é maior ou igual.
R10. Cache com defeito é ignorado e o terminal avisa (`cacheProblem`).
R11. O download só acontece com `--atualizar`. O endereço é `SPECIALIST_CATALOG_URL` ou `<site>/catalog.json`.
R12. `downloadCatalog` só aceita https, espera 15 s, recusa redirecionamento para fora do https e recusa texto acima de 5 MB.
R13. O catálogo baixado passa pela mesma validação antes de ser usado. `saveCache` grava num temporário e troca de nome.
R14. Falha no download não interrompe: o terminal avisa e segue com o catálogo que já tem.
R15. `matchesSearch` exige todas as palavras, sem acento; se não achar, tenta a busca com erro de digitação de `filtros.ts`.
R16. `resolveChoice` aceita id, rótulo ou apelido (`programa`, `conector`, `pc`...), sem acento e com plural simples.

## Arquivos

- `packages/core/src/catalog.ts:53` — `validateCatalog`
- `packages/core/src/catalog.ts:102` — `normalizeCatalog`
- `packages/core/src/catalog.ts:147` — `downloadCatalog`
- `packages/core/src/node/catalog.ts:23` — `loadCatalog` e `saveCache`
- `packages/cli/src/context.ts:55` — `getCatalog` (`--atualizar`)

## Testes

- `packages/core/test/core.test.ts` — validação, cache mais novo, download recusado fora do https
- `packages/core/test/isomorfico.test.ts` — o núcleo roda sem Node

## Falhas conhecidas

- O catálogo baixado não tem hash nem assinatura: quem controla `SPECIALIST_CATALOG_URL` ou o site troca os comandos de instalação (`packages/core/src/catalog.ts:147`).
- O limite de 5 MB conta caracteres (`text.length`), não bytes (`packages/core/src/catalog.ts:168`).
- A validação do núcleo aceita `one` sem `win` e sem `mac`; a do build exige os dois como texto, mas aceita texto vazio (`scripts/validar.mjs:11`).
