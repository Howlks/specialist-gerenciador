# Idioma

> Estado: pronto · Área: site

## O que faz
O site existe em português e em inglês, numa página só por rota.
O HTML sai em português e o navegador troca os textos para o idioma da pessoa.

## Regras
R1. Ordem de escolha: `?lang=` na URL, depois o idioma salvo, depois o navegador, depois o fuso.
R2. `?lang=` aceita `pt` ou `en`. Só os dois primeiros caracteres contam.
R3. Automático: português se o navegador tiver qualquer idioma `pt` ou se o fuso for um dos 16 do Brasil. Senão, inglês.
R4. Um script antes da primeira pintura esconde o corpo quando a página vai abrir em inglês, para não piscar o português.
R5. O atributo `lang` do `<html>` acompanha o idioma: `pt-BR` ou `en`.
R6. Os botões PT e EN gravam a escolha em `lang` no estado local e mostram um aviso.
R7. Se a URL já tem `?lang=`, a troca atualiza o parâmetro. Se não tem, a URL não muda.
R8. `?lang=` sozinho não grava a escolha: vale só para aquela abertura.
R9. O título da aba segue o idioma em todas as páginas, também depois de cada navegação.
R10. Textos do catálogo em inglês caem para o português quando falta tradução.
R11. Toda chave do dicionário tem português e inglês.
R12. As páginas legais não usam este mecanismo: cada idioma tem o seu endereço (ver [paginas-legais.md](paginas-legais.md)).
R13. Datas e datas relativas usam o horário do build na hidratação e o horário real depois.

## Arquivos
- `apps/web/src/lib/i18n/detectar.ts:24` — ordem de escolha
- `apps/web/src/lib/i18n/script-idioma.ts:6` — script antes da pintura
- `apps/web/src/lib/i18n/IdiomaProvider.tsx:32` — troca e gravação
- `apps/web/src/features/layout/SeletorIdioma.tsx` — botões PT e EN
- `apps/web/src/features/layout/TituloPagina.tsx:21` — título da aba
- `apps/web/src/lib/i18n/textos/` — dicionário

## Testes
- `apps/web/test/logica.test.ts` — ordem de escolha e queda para o português
- `apps/web/test/textos.test.ts` — toda chave nos dois idiomas, chaves montadas no código
- `apps/web/test/regressoes.test.tsx` — título da aba e tamanho dos botões

## Falhas conhecidas
- O idioma não sincroniza com a conta (ver [conta-google.md](conta-google.md)).
- Buscador que não roda JavaScript só vê o português.
