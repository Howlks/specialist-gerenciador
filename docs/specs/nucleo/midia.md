# Mídia: prévia e vídeos de criadores

> Estado: parcial · Área: núcleo

## O que faz

Regras comuns ao site e ao gerenciador para mostrar a prévia (antes e depois) e os vídeos de criadores de um item ou pack. Nada é baixado nem hospedado: só o player oficial, depois do clique.

## Regras

R1. Só dois formatos de vídeo valem: `https://www.youtube.com/watch?v=<11 caracteres>` e `https://www.instagram.com/(p|reel)/<5 a 40 caracteres>/`.
R2. O player do YouTube é `https://www.youtube-nocookie.com/embed/<id>`. O do Instagram é `https://www.instagram.com/<p|reel>/<id>/embed`.
R3. As únicas origens de frame permitidas são `https://www.youtube-nocookie.com` e `https://www.instagram.com` (`ORIGENS_PLAYER`).
R4. `videosParaMostrar` descarta links fora do formato e põe primeiro os vídeos no idioma da página, depois os sem idioma, depois os do outro idioma.
R5. `videosDoPack` usa os vídeos do pack. Sem nenhum, usa o primeiro vídeo de cada item, sem repetir.
R6. Um pack mostra no máximo 4 vídeos.
R7. Cada vídeo no catálogo tem `url`, `titulo`, `criador`, `canal`, `verificado` (AAAA-MM-DD) e `idioma` opcional. Máximo de 6 por item ou pack.
R8. A prévia tem `antes`, `depois` (imagens em `/previas/<id>/`, até 400 KB), `tarefa`, `tarefaEn`, `clipe` opcional (até 3 MB, até 20 s) e `credito` com licença.
R9. As regras R7 e R8 são conferidas no build (`scripts/validar.mjs`), não neste módulo.

## Arquivos

- `packages/core/src/midia.ts:43` — `plataformaDoVideo`, `playerDoVideo`
- `packages/core/src/midia.ts:59` — `videosParaMostrar`
- `packages/core/src/midia.ts:66` — `videosDoPack`
- `scripts/validar.mjs:66` — `validarPrevia`
- `scripts/validar.mjs:108` — `validarVideos`

## Testes

- Sem teste em `packages/core`. Cobertos em `apps/web/test/midia.test.tsx` e `apps/gerenciador/tests/agente/midia.test.ts`.

## Falhas conhecidas

- Nenhum item tem `previa` hoje, e a pasta `apps/web/public/previas/` não existe: só o estado vazio aparece.
- `docs/PREVIA.md:88` diz "o primeiro vídeo de cada item"; o código corta em 4 (`packages/core/src/midia.ts:66`).
