# Prévia e vídeos de criadores

> Estado: parcial · Área: site

## O que faz

Cada item e cada pack pode mostrar uma prévia (o mesmo pedido sem e com ele) e vídeos de criadores.
Hoje nenhum item ou pack tem prévia: só o estado vazio aparece. 39 itens têm vídeos.
O gerenciador usa as mesmas regras (ver [drawer-and-media.md](../manager/drawer-and-media.md)). Os frames permitidos estão na R12 de [routes-and-static-export.md](routes-and-static-export.md).

## Regras

### Prévia (campo `previa` em `data/catalogo.json`, em item ou pack)

R1. `antes` e `depois` são obrigatórios e com `src` diferente. `src` em `/previas/<pasta>/<arquivo>`, nomes em minúsculas (`a-z0-9._-`, até 64 letras), extensão webp, avif, png, jpg ou jpeg.
R2. Cada imagem com até 400 KB. O arquivo precisa existir em `apps/web/public/previas/`.
R3. `alt` e `altEn` com 10 a 300 letras, em cada imagem e no clipe. `tarefa` e `tarefaEn` com 20 a 500 letras.
R4. `clipe` é opcional: mp4 ou webm, até 3 MB, `segundos` inteiro de 1 a 20. Toca mudo, em laço, só com clique no controle, com a imagem `depois` como capa.
R5. `credito.autor` obrigatório, até 120 letras. `credito.licenca` é uma destas: `proprio`, `CC0-1.0`, `CC-BY-4.0`, `CC-BY-SA-4.0`, `MIT`, `Apache-2.0`, `BSD-2-Clause`, `BSD-3-Clause`.
R6. Licença diferente de `proprio` exige `credito.fonte` com link https.
R7. Endereço de fora no `src` é recusado pelo `npm run validar`.
R8. Sem prévia, a tela mostra o estado vazio com o que o item ou pack instala e faz.

### Vídeos (campo `videos`, em item ou pack)

R10. Só `https://www.youtube.com/watch?v=<11 caracteres>` ou `https://www.instagram.com/(p|reel)/<id>/`.
R11. De 1 a 6 vídeos, sem repetir. Cada um com `titulo`, `criador`, `canal` e `verificado` (AAAA-MM-DD). `idioma` é `pt` ou `en`.
R12. Antes do clique, a tela mostra um cartão próprio. Nada é pedido ao YouTube ou ao Instagram, nem a miniatura.
R13. Depois do clique, entra o player oficial: `youtube-nocookie.com/embed/<id>` ou `instagram.com/<p|reel>/<id>/embed`. Não toca sozinho.
R14. O frame usa `referrerpolicy="strict-origin-when-cross-origin"`.
R15. Os links do vídeo original e do canal ficam sempre à vista.
R16. Ordem: vídeos no idioma da página primeiro, depois os sem idioma, depois os do outro idioma.
R17. Pack com `videos` mostra até 4 deles. Pack sem `videos` mostra o primeiro vídeo de cada item, sem repetir, no máximo 4.
R18. O vídeo nunca é baixado, cortado ou hospedado aqui.

### Detalhes da validação e da tela

R19. Campo desconhecido em `previa` é recusado pelo `npm run validar`.
R20. Na tela, o crédito mostra o autor e a licença. `proprio` vira o texto traduzido "feitas pelo Specialist Agent, CC BY 4.0". Com `fonte`, entra o link "fonte".
R21. `titulo` e `criador` com até 200 letras. Campo desconhecido no vídeo é recusado. O campo antigo `video` no item é recusado.
R22. `canal` no YouTube: `https://www.youtube.com/` com `@nome`, `channel/UC<22>`, `c/<nome>` ou `user/<nome>`. No Instagram: `https://www.instagram.com/<perfil>/`.
R23. Abaixo da lista, um aviso diz que o player só carrega no clique.
R24. Vídeo com link fora da R10 some da tela sem aviso: não entra na lista e o cartão não desenha nada.
R25. No "Mais detalhes" do Meu setup, o link do tutorial é o primeiro vídeo do YouTube do item, na ordem da R16. Sem vídeo do YouTube, é uma busca no YouTube por `<nome> tutorial`.

## Arquivos

- `packages/core/src/midia.ts:37` — links aceitos, player, ordem e vídeos do pack
- `apps/web/src/features/midia/Previa.tsx:21` — prévia, crédito e estado vazio
- `apps/web/src/features/midia/CartaoVideo.tsx:13` — cartão, player e lista
- `scripts/validar.mjs:66` — regras da prévia
- `scripts/validar.mjs:108` — regras dos vídeos
- `apps/web/src/features/setup/LinhaSetup.tsx:26` — tutorial no Meu setup
- `apps/web/src/features/setup/youtube.ts:10` — link do tutorial ou busca

## Testes

- `apps/web/test/midia.test.tsx` — regras da prévia e dos vídeos, cartão, player, pack e política de conteúdo

## Falhas conhecidas

- Nenhum item ou pack tem `previa` e a pasta `apps/web/public/previas/` não existe.
- O site não confere o `src` da prévia na tela: confia no `npm run validar` do build.
- A pasta da prévia não é amarrada ao id do item ou pack, embora a mensagem diga `/previas/<id>/` (`scripts/validar.mjs:56`, `scripts/validar.mjs:75`).
- "Diferentes" só compara o `src`: a mesma imagem com outro nome passa (`scripts/validar.mjs:83`).
- `clipe.segundos` é só declarado: ninguém mede a duração real do arquivo (`scripts/validar.mjs:87`).
- Pack aceita até 6 `videos` no validar (`scripts/validar.mjs:102`), mas a tela corta em 4 sem aviso (`packages/core/src/midia.ts:67`).
