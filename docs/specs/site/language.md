# Idioma

> Estado: pronto · Área: site

## O que faz
O site existe em português e em inglês, numa página só por rota.
O HTML sai em português e o navegador troca os textos para o idioma da pessoa.

## Regras
R1. Ordem de escolha: `?lang=` na URL, depois o idioma salvo, depois o automático da R3.
R2. `?lang=` aceita `pt` ou `en`. Só os dois primeiros caracteres contam.
R3. Automático: português se o navegador tiver qualquer idioma `pt` ou se o fuso for um dos 16 do Brasil. Senão, inglês. Navegador e fuso não têm ordem entre si: basta um dos dois.
R4. Um script antes da primeira pintura repete a ordem da R1 e esconde o corpo quando a página vai abrir em inglês. O corpo volta a aparecer quando o React troca os textos ou, no máximo, depois de 1,5 s. Com `prefers-reduced-motion`, o corpo não é escondido e o português pode piscar.
R5. O atributo `lang` do `<html>` acompanha o idioma: `pt-BR` ou `en`.
R6. Os botões PT e EN gravam a escolha em `lang` no estado local e mostram um aviso já no idioma novo.
R7. Se a URL já tem `?lang=`, a troca atualiza o parâmetro. Se não tem, a URL não muda.
R8. `?lang=` sozinho não grava a escolha. Ele vale na navegação dentro do site, mesmo depois que o parâmetro some da URL. Ao recarregar sem o parâmetro, valem o idioma salvo e o automático.
R9. O título da aba segue o idioma em todas as páginas, também depois de cada navegação.
R10. Textos do catálogo em inglês caem para o português quando falta tradução.
R11. Toda chave do dicionário tem português e inglês.
R12. As páginas legais não usam este mecanismo: cada idioma tem o seu endereço (ver [legal-pages.md](legal-pages.md)).
R13. Datas e datas relativas usam o horário do build na hidratação e o horário real depois.
R14. Clicar no botão do idioma já ativo não faz nada: não grava a escolha nem mostra aviso. Quem abriu com `?lang=en` e clica EN continua sem escolha salva.
R15. A página 404 não usa este mecanismo: é bilíngue fixa, com `lang="pt-BR"`, título nos dois idiomas e um link para `/?lang=en`.

## Arquivos
- `apps/web/src/lib/i18n/detectar.ts:24` — ordem de escolha
- `apps/web/src/lib/i18n/script-idioma.ts:7` — script antes da pintura
- `apps/web/src/app/globals.css:7` — corpo escondido por até 1,5 s e exceção para `prefers-reduced-motion` (linha 38)
- `apps/web/src/lib/i18n/IdiomaProvider.tsx:32` — troca e gravação
- `apps/web/src/features/layout/SeletorIdioma.tsx:11` — botões PT e EN, clique no idioma ativo e aviso
- `apps/web/src/features/layout/TituloPagina.tsx:21` — título da aba
- `apps/web/src/app/global-not-found.tsx` — página 404 bilíngue fixa
- `apps/web/src/lib/i18n/textos/` — dicionário

## Testes
- `apps/web/test/logica.test.ts` — ordem de escolha, navegador ou fuso do Brasil, e queda para o português
- `apps/web/test/textos.test.ts` — toda chave nos dois idiomas, chaves montadas no código
- `apps/web/test/regressoes.test.tsx` — título da aba e tamanho dos botões
- R4, R8, R14 e R15: sem teste.

## Falhas conhecidas
- O idioma não sincroniza com a conta (ver [site-google-account.md](site-google-account.md)).
- Buscador que não roda JavaScript só vê o português. O HTML anuncia `hreflang` en em `/?lang=en` (`apps/web/src/app/(site)/layout.tsx:19`), mas esse endereço serve o mesmo HTML em português.
- Diferença mínima entre o script e o React: o script não tira espaços dos idiomas do navegador (`apps/web/src/lib/i18n/script-idioma.ts:7`), e `detectLang` tira (`apps/web/src/lib/i18n/detectar.ts:30`).
