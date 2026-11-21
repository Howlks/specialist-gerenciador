# Publicação do site e modo manutenção

> Estado: parcial · Área: operação

## O que faz

O site é exportado como páginas estáticas em `apps/web/out` e publicado na branch `gh-pages`, que o GitHub Pages serve em `specialistagent.com.br`. O modo manutenção troca todas as páginas por um aviso, sem mexer nos arquivos que o gerenciador e os instaladores leem.

## Regras

**Action "Publicar o site"**
R1. Gatilhos: push em `main` ou `v3` que muda `apps/web/**`, `packages/**`, `data/**`, `catalog/**` ou `scripts/**`; fim de "Atualizar catálogo" e de "Vitrine da comunidade" com sucesso; "Run workflow"; chamada por "Lançar versão".
R2. Só roda sozinha com `SA_AUTOMACAO=ligada`.
R3. Passos: `npm ci`, `npm run build`, conferir `index.html`, `CNAME`, `.nojekyll` e `catalog.json`, publicar `apps/web/out` em `gh-pages` (com `clean: true`).
R4. Permissão: `contents: write`. Uma execução por vez. Limite de 20 minutos.

**Publicar à mão**
R5. `npm run build && npm run publicar`. O script confere os quatro arquivos, copia `apps/web/out` para a `gh-pages` e dá push.
R6. Cada publicação é um commit novo na `gh-pages`. Site igual ao publicado: não faz nada.

**Modo manutenção**
R7. Liga com `"ligada": true` em `data/manutencao.json`. O texto do aviso vem de `texto`.
R8. Só age numa Action cujo nome não é "Validar", ou com a variável `MANUTENCAO=1`.
R9. Troca todo arquivo `.html` de `apps/web/out` por uma página de aviso com `noindex`.
R10. Continuam iguais: `app.json`, `catalog.json`, `cursos.json`, `instalar.sh` e `instalar.ps1`.
R11. Roda no fim de `npm run build`. Sem `apps/web/out`, sai com 1.

## Arquivos

- `.github/workflows/publicar-site.yml` — Action
- `scripts/publicar-site.mjs:15` — publicação manual
- `scripts/manutencao.mjs:16` — quando o modo age
- `data/manutencao.json` — chave e texto
- `apps/web/scripts/pos-build.mjs` — confere o export e copia os arquivos de navegação

## Testes

- `apps/web/test/exportacao.test.ts` — site exportado (roda sem manutenção)
- Sem teste para `manutencao.mjs` e `publicar-site.mjs`.

## Falhas conhecidas

- O site está fora do ar: o repositório é privado, o GitHub Pages grátis só publica repositório público, e o domínio devolve 404.
- `data/manutencao.json` está com `ligada: true`. Qualquer publicação por Action sai como aviso.
- Na branch `v3` de hoje a trava `SA_AUTOMACAO` não existe: "Publicar o site" roda a cada gatilho e grava a página de manutenção na `gh-pages`.
- O agente instalado lê `/app.json` do site para se atualizar. Em manutenção o arquivo continua publicado; com o Pages desligado, ninguém se atualiza.
- As páginas de aviso respondem 200. Buscadores veem `noindex`, mas não um código de indisponibilidade.
- Nenhum doc descreve o modo manutenção; `docs/PUBLICAR.md` só o cita de passagem.
