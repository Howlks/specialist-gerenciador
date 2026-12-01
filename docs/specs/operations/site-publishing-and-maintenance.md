# Publicação do site e modo manutenção

> Estado: parcial · Área: operação

## O que faz

O site é exportado como páginas estáticas em `apps/web/out` e publicado na branch `gh-pages`, que o GitHub Pages serve em `specialistagent.com.br`. O build termina com o modo manutenção, que pode trocar as páginas por um aviso antes da publicação. As regras do modo estão em [site/maintenance-mode.md](../site/maintenance-mode.md).

## Regras

**Action "Publicar o site"**
R1. Gatilhos: push em `main` ou `v3` que muda `apps/web/**`, `packages/**`, `data/**`, `catalog/**` ou `scripts/**`; fim de "Atualizar catálogo" e de "Vitrine da comunidade" com sucesso; "Run workflow"; chamada por "Lançar versão".
R2. Só roda sozinha com `SA_AUTOMACAO=ligada`.
R3. Passos: `npm ci`, `npm run build`, conferir `index.html`, `CNAME`, `.nojekyll` e `catalog.json`, publicar `apps/web/out` em `gh-pages` (com `clean: true`).
R4. Permissão: `contents: write`. Uma execução por vez. Limite de 20 minutos.

**Publicar à mão**
R5. `npm run build && npm run publicar`. O script confere os quatro arquivos, apaga tudo da `gh-pages` (menos `.git`), copia `apps/web/out` por cima e dá push. O efeito é o mesmo de `clean`.
R6. Cada publicação é um commit novo na `gh-pages`. Site igual ao publicado: não faz nada.

**Build**
R11. `npm run build` roda, nesta ordem: `scripts/dados.mjs`, o build do `apps/web` (com o `postbuild`) e `scripts/manutencao.mjs`. Quando o modo age, todo `.html` de `apps/web/out` vira o aviso, `404.html` inclusive; quando não age, o script sai com 0 sem mexer em nada.

**Casos de borda**
R12. Action chamada por outra, aceita o input `ref` (tag ou branch) e faz o checkout dele. "Lançar versão" passa a tag da versão nova: o site sai da tag, não da branch.
R13. O `publicar` exige a branch `gh-pages` em `origin`. Sem ela, o `git fetch` falha e o script para.
R14. O `postbuild` para o build se faltar `.nojekyll`, `index.html`, `404.html`, `catalog.json`, `app.json`, `cursos.json`, `termos.html`, `terms.html`, `.well-known/security.txt` ou `robots.txt`. Ele não cobra o `CNAME`: só a Action (R3) e o `publicar` (R5) cobram.

## Arquivos

- `.github/workflows/publicar-site.yml:33` — trava e gatilhos; `:17` input `ref`
- `.github/workflows/lancar-versao.yml:175` — chama a publicação com a tag
- `scripts/publicar-site.mjs:23` — publicação manual
- `scripts/manutencao.mjs:17` — quando o modo age
- `data/manutencao.json` — chave e texto do aviso
- `apps/web/scripts/pos-build.mjs:32` — confere o export e copia os arquivos de navegação
- `package.json:12` — ordem do build

## Testes

- `apps/web/test/exportacao.test.ts` — site exportado. Só pula quando falta `index.html` (`apps/web/test/exportacao.test.ts:12`); não confere se a manutenção agiu. Com o aviso no lugar, falha.
- Sem teste para `manutencao.mjs` e `publicar-site.mjs`.

## Falhas conhecidas

- O site está fora do ar: o repositório é privado, o GitHub Pages grátis só publica repositório público, e o domínio devolve 404.
- `data/manutencao.json:2` está com `ligada: true`. Qualquer publicação por Action sai como aviso.
- Na `origin/v3` de hoje a trava `SA_AUTOMACAO` não existe (`.github/workflows/publicar-site.yml:30` de lá): "Publicar o site" roda a cada gatilho e grava a página de manutenção na `gh-pages`.
- Com `ligada: true`, nenhuma versão sai. O job `testar` de "Lançar versão" roda `npm test` (`.github/workflows/lancar-versao.yml:70`), que faz o build numa Action que não é "Validar"; `scripts/manutencao.mjs:16` troca as páginas, e `apps/web/test/exportacao.test.ts:41` e `:45` cobram `<!DOCTYPE html>` e `Specialist <b>Agent</b>`, que o aviso não tem (`scripts/manutencao.mjs:25`). Conclusão por leitura; não foi rodado.
- O agente instalado lê `/app.json` do site para se atualizar. Em manutenção o arquivo continua publicado; com o Pages desligado, ninguém se atualiza.
- As páginas de aviso respondem 200 e a `404.html` trocada responde 404 com o aviso (`scripts/manutencao.mjs:67`). Buscadores veem `noindex`, mas não um código de indisponibilidade.
