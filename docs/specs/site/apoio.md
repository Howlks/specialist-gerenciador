# Apoio (Pix e GitHub Sponsors)

> Estado: parcial · Área: site

## O que faz
Mostra como apoiar o projeto: Pix com QR code gerado no navegador e GitHub Sponsors.
Hoje nenhum dos dois está ligado em `data/config.json`: a página `/apoie` mostra "em breve".

## Regras
R1. Tudo vem de `apoio` no config: `githubSponsors`, `pix` (`chave`, `nome`, `cidade`) e `outros` (links https).
R2. Sem nenhum apoio ligado, o botão do topo e a faixa do início não aparecem.
R3. A página `/apoie` sempre existe. O que não está ligado aparece como "em breve", sem link quebrado.
R4. `/apoie` é a única página em que o texto "em breve" pode aparecer.
R5. Pix: o site monta o "copia e cola" (BR Code) com CRC16 no fim. Não há servidor.
R6. Nome do Pix com até 25 caracteres e cidade com até 15, sem acento, em maiúsculas. Vazios viram `APOIO` e `BRASIL`.
R7. O QR code é gerado com a biblioteca local `/vendor/qrcode.js`, carregada só quando a janela abre.
R8. Se o QR não gerar, o código de copiar continua disponível.
R9. Em português o Pix vem primeiro. Em inglês, o GitHub Sponsors.
R10. O link do Sponsors é `https://github.com/sponsors/<nome>`.
R11. Links de afiliado aparecem sempre marcados, com `rel="sponsored"` e o aviso.
R12. Não há anúncio nem Pro à venda. O Pro e os cursos só aparecem como "em breve" em `/apoie`.

## Arquivos
- `apps/web/src/features/apoio/pix.ts:32` — BR Code e CRC
- `apps/web/src/features/apoio/DialogoApoio.tsx:40` — janela de apoio
- `apps/web/src/features/apoio/Apoie.tsx:65` — página `/apoie`
- `apps/web/src/features/apoio/FaixaApoio.tsx` — faixa do início
- `apps/web/src/lib/config.ts:80` — `temApoio`
- `apps/web/src/lib/scripts-externos.ts` — QR code local

## Testes
- `apps/web/test/logica.test.ts` — CRC do exemplo do Banco Central e código bem formado
- `apps/web/test/componentes.test.tsx` — `/apoie` com e sem Pix, Sponsors e afiliado; apoio escondido
- `apps/web/test/textos.test.ts` — "em breve" só na página Apoie

## Falhas conhecidas
- `.github/FUNDING.yml` aponta para `/apoie`, que hoje só mostra "em breve".
