# Mídia: prévia e vídeos de criadores

> Estado: parcial · Área: núcleo

## O que faz

Regras comuns ao site e ao gerenciador para mostrar a prévia (antes e depois) e os vídeos de criadores de um item ou pack. Nada é baixado nem hospedado: só o player oficial, depois do clique.

## Regras

R1. Só dois formatos de vídeo valem: `https://www.youtube.com/watch?v=<11 caracteres>` e `https://www.instagram.com/(p|reel)/<5 a 40 caracteres>/`.
R2. O player do YouTube é `https://www.youtube-nocookie.com/embed/<id>`. O do Instagram é `https://www.instagram.com/<p|reel>/<id>/embed`.
R3. `ORIGENS_PLAYER` tem só `https://www.youtube-nocookie.com` e `https://www.instagram.com`. O `frame-src` do gerenciador é só essa lista. O do site soma `https://accounts.google.com` e `https://giscus.app`.
R4. `videosParaMostrar` descarta links fora do formato e põe primeiro os vídeos no idioma da página, depois os sem idioma, depois os do outro idioma.
R5. `videosDoPack`: se a lista `videos` do pack não está vazia, usa só ela, já filtrada e ordenada (R4), mesmo que nenhum link sobre. Se está vazia ou falta, pega de cada item o primeiro vídeo depois de R4; se esse já saiu, o item fica sem vídeo.
R6. Um pack mostra no máximo 4 vídeos.
R7. Cada vídeo no catálogo tem `url`, `titulo` e `criador` (até 200 letras), `canal`, `verificado` (AAAA-MM-DD) e `idioma` opcional (`pt` ou `en`). De 1 a 6 por item ou pack. Campo desconhecido, vídeo repetido e o campo antigo `video` no item são erro.
R8. A prévia tem `antes`, `depois`, `tarefa`, `tarefaEn`, `clipe` opcional e `credito`. Qualquer outro campo é erro.
R9. As regras R7, R8 e R13 a R16 são conferidas no build (`scripts/validar.mjs`), não em `packages/core/src/midia.ts`.
R10. O cartão do vídeo mostra título, criador e plataforma, sem buscar miniatura. O iframe só nasce depois do clique, sem `autoplay` e com `referrerPolicy` `strict-origin-when-cross-origin`. Os links do vídeo original e do canal ficam sempre à vista.
R11. O clipe da prévia toca mudo, em loop, com controles, sem `autoplay` e com `preload="none"`.
R12. No gerenciador, as imagens e o clipe da prévia vêm do site (`ORIGEM_SITE`, `https://specialistagent.com.br`), a única origem de fora em `media-src` e a única a mais em `img-src` além de `*.googleusercontent.com`. Ele manda `Referrer-Policy: strict-origin-when-cross-origin` e `X-Frame-Options: DENY`.
R13. O `canal` casa com a plataforma: no YouTube, `@nome`, `channel/UC…`, `c/` ou `user/`; no Instagram, o perfil `https://www.instagram.com/<nome>/`.
R14. `antes` e `depois` são webp, avif, png, jpg ou jpeg em `/previas/<id>/`, até 400 KB, e não podem ser o mesmo arquivo. O clipe é mp4 ou webm, até 3 MB, de 1 a 20 s. Cada arquivo precisa existir em `apps/web/public`.
R15. Cada imagem e o clipe têm `alt` e `altEn` de 10 a 300 letras. `tarefa` e `tarefaEn` têm de 20 a 500 letras.
R16. `credito.autor` é obrigatório, até 120 letras. `credito.licenca` é uma de `proprio`, `CC0-1.0`, `CC-BY-4.0`, `CC-BY-SA-4.0`, `MIT`, `Apache-2.0`, `BSD-2-Clause` e `BSD-3-Clause`. Fora de `proprio`, `credito.fonte` é um link `https://`.

## Arquivos

- `packages/core/src/midia.ts:35`, `:43`, `:49` — `ORIGENS_PLAYER`, `plataformaDoVideo`, `playerDoVideo`
- `packages/core/src/midia.ts:59`, `:66` — `videosParaMostrar`, `videosDoPack`
- `scripts/validar.mjs:66` — `validarPrevia`
- `scripts/validar.mjs:108` — `validarVideos`
- `apps/web/src/lib/csp.ts:8` — `frame-src` do site
- `apps/web/src/features/midia/CartaoVideo.tsx:13` — cartão e lista de vídeos no site
- `apps/gerenciador/src/interface/src/features/midia/Midia.tsx:13` — prévia e cartão no gerenciador
- `apps/gerenciador/src/agente/servidor.ts:43` — `ORIGEM_SITE` e a política de conteúdo

## Testes

- `apps/web/test/midia.test.tsx` — validação da prévia e dos vídeos, player, ordem por idioma, `videosDoPack` (só o caminho feliz), cartão do site, clipe mudo e sem `autoplay`, `frame-src` do site.
- `apps/gerenciador/tests/agente/midia.test.ts` — política de conteúdo e cabeçalhos do gerenciador.
- Sem teste em `packages/core`. Sem teste do cartão e da prévia do gerenciador, nem de `preload="none"`.

## Falhas conhecidas

- Nenhum item nem pack tem `previa` hoje, e a pasta `apps/web/public/previas/` não existe: só o estado vazio aparece.
- `docs/PREVIEW.md:88` diz "o primeiro vídeo de cada item"; o código corta em 4 e pega o primeiro depois da ordem por idioma (`packages/core/src/midia.ts:70-73`).
- Os regex de URL estão copiados em `packages/core/src/midia.ts:37-38` e `scripts/validar.mjs:103-104`, sem fonte única: se um mudar sozinho, o build aceita link que a tela descarta.
- suspeita: o gerenciador monta o endereço da prévia com `siteUrl(catalog)` (`apps/gerenciador/src/interface/src/lib/catalog.ts:57`), que usa `catalog.site` se existir; outra origem ali seria bloqueada pela CSP, que só libera `ORIGEM_SITE` (`apps/gerenciador/src/agente/servidor.ts:43-44`).
