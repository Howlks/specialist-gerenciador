# Prévia e vídeos de criadores

> Estado: parcial · Área: site

## O que faz
Cada item e cada pack pode mostrar uma prévia (o mesmo pedido sem e com ele) e vídeos de criadores.
Hoje nenhum item ou pack tem prévia: só o estado vazio aparece. 39 itens têm vídeos.

## Regras
### Prévia (campo `previa` em `data/catalogo.json`)
R1. `antes` e `depois` são obrigatórios e diferentes. `src` em `/previas/<id>/<arquivo>`, com extensão webp, avif, png, jpg ou jpeg.
R2. Cada imagem com até 400 KB. O arquivo precisa existir em `apps/web/public/previas/`.
R3. `alt` e `altEn` com 10 a 300 letras. `tarefa` e `tarefaEn` com 20 a 500 letras.
R4. `clipe` é opcional: mp4 ou webm, até 3 MB, `segundos` de 1 a 20. Toca mudo, em laço, só com clique no controle.
R5. `credito.autor` obrigatório. `credito.licenca` é uma destas: `proprio`, `CC0-1.0`, `CC-BY-4.0`, `CC-BY-SA-4.0`, `MIT`, `Apache-2.0`, `BSD-2-Clause`, `BSD-3-Clause`.
R6. Licença diferente de `proprio` exige `credito.fonte` com link https.
R7. Endereço de fora no `src` é recusado pelo `npm run validar`.
R8. Sem prévia, a tela mostra o estado vazio com o que o item ou pack instala e faz.
R9. Curadoria: mesmo pedido, mesmo projeto e mesma janela nas duas imagens. Sem escolher a melhor tentativa só no "depois". Imagem gerada por IA não vale.

### Vídeos (campo `videos`)
R10. Só `https://www.youtube.com/watch?v=<11 caracteres>` ou `https://www.instagram.com/(p|reel)/<id>/`.
R11. De 1 a 6 vídeos, sem repetir. Cada um com `titulo`, `criador`, `canal` e `verificado`. `idioma` é `pt` ou `en`.
R12. Antes do clique, a tela mostra um cartão próprio. Nada é pedido ao YouTube ou ao Instagram, nem a miniatura.
R13. Depois do clique, entra o player oficial: `youtube-nocookie.com/embed/<id>` ou `instagram.com/<p|reel>/<id>/embed`. Não toca sozinho.
R14. O frame usa `referrerpolicy="strict-origin-when-cross-origin"`.
R15. Os links do vídeo original e do canal ficam sempre à vista.
R16. Ordem: vídeos no idioma da página primeiro, depois os sem idioma, depois os do outro idioma.
R17. Pack sem `videos` mostra o primeiro vídeo de cada item, sem repetir, no máximo 4.
R18. O vídeo nunca é baixado, cortado ou hospedado aqui.

## Arquivos
- `packages/core/src/midia.ts:37` — links aceitos, player e ordem
- `apps/web/src/features/midia/Previa.tsx:21` — prévia e estado vazio
- `apps/web/src/features/midia/CartaoVideo.tsx:23` — cartão e player
- `scripts/validar.mjs:66` — regras da prévia
- `scripts/validar.mjs:108` — regras dos vídeos
- `apps/web/src/lib/csp.ts:8` — frames permitidos

## Testes
- `apps/web/test/midia.test.tsx` — regras da prévia e dos vídeos, cartão, player, pack e política de conteúdo

## Falhas conhecidas
- Nenhum item ou pack tem `previa` e a pasta `apps/web/public/previas/` não existe.
- O site não confere o `src` da prévia na tela: confia no `npm run validar` do build.
