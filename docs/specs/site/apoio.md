# Apoio (Pix e GitHub Sponsors)

> Estado: parcial · Área: site

## O que faz
Mostra como apoiar o projeto: Pix com QR code gerado no navegador, GitHub Sponsors, outros links e afiliados marcados.
Hoje nenhum apoio está ligado em `data/config.json`: a página `/apoie` mostra "em breve".

## Regras
R1. Tudo vem de `apoio` no config: `githubSponsors`, `pix` (`chave`, `nome`, `cidade`) e `outros` (só links `https://`; os outros somem).
R2. Sem nenhum apoio ligado (`temApoio` falso), não aparecem o botão do topo, a faixa do início nem o botão "Apoiar" da seção Terminal do início. Este último só existe também com `npm.versao`.
R3. A página `/apoie` sempre existe. O que não está ligado aparece como "em breve", sem link quebrado.
R4. `/apoie` é a única página em que o texto "em breve" pode aparecer.
R5. Pix: o site monta o "copia e cola" (BR Code) com CRC16 no fim. Não há servidor.
R6. Nome do Pix com até 25 caracteres e cidade com até 15, sem acento, em maiúsculas, sem nenhum caractere fora de `[A-Za-z0-9 .-]`. Vazios viram `APOIO` e `BRASIL`.
R7. O QR code é gerado com a biblioteca local `/vendor/qrcode.js`, carregada sob demanda: na janela, quando ela abre; em `/apoie`, ao abrir a página, se o Pix estiver ligado.
R8. Se o QR não gerar, o código de copiar continua disponível.
R9. Em português o Pix vem primeiro. Em inglês, o GitHub Sponsors. Vale na página e na janela.
R10. O link do Sponsors é `https://github.com/sponsors/<nome>`.
R11. Links de afiliado aparecem sempre marcados, com `rel="sponsored"` e o aviso, em `/apoie` e na gaveta do item (regras da gaveta em `site/gaveta-do-item.md`).
R12. Não há anúncio nem Pro à venda. O Pro e os cursos só aparecem como "em breve" em `/apoie`.
R13. O rodapé sempre mostra o link para `/apoie`, com ou sem apoio ligado.
R14. A chave Pix aparece em texto ("Chave Pix: …"). O botão de copiar, se a área de transferência falhar, seleciona o campo e avisa.
R15. A janela sem nada ligado mostra "O apoio ainda não foi configurado.". Ela sempre traz o link "Ver todas as formas de apoiar" para `/apoie`.
R16. Link de `outros` sem nome aparece como "Outro jeito de apoiar", na página e na janela.
R17. Afiliados em `/apoie`: "GPU na nuvem" nos dois idiomas; Amazon e loja de peças só em português. Sem nenhum, mostra "Nenhum programa de afiliado está ligado agora."
R18. O aviso de afiliado é `en.avisoAfiliado` em inglês (se houver), senão `afiliados.aviso`, senão o texto padrão `afil.default`.
R19. `/apoie` também mostra "Outras formas de ajudar" (estrela no repositório, `/setup` e o `CONTRIBUTING.md` da `v3`) e o link para a página de transparência.
R20. A chave Pix não é validada: qualquer texto não vazio liga o Pix.

## Arquivos
- `apps/web/src/features/apoio/pix.ts:32` — BR Code e CRC
- `apps/web/src/features/apoio/DialogoApoio.tsx:40` — janela de apoio e o bloco `Pix`
- `apps/web/src/features/apoio/Apoie.tsx:59` — página `/apoie` e afiliados dela
- `apps/web/src/features/apoio/FaixaApoio.tsx` — faixa do início
- `apps/web/src/features/inicio/Terminal.tsx:28` — botão de apoio da seção Terminal
- `apps/web/src/features/layout/Rodape.tsx:41` — link fixo para `/apoie`
- `apps/web/src/features/gaveta/Afiliados.tsx:17` — afiliados da gaveta
- `apps/web/src/lib/config.ts:80` — `temApoio`
- `apps/web/src/lib/scripts-externos.ts:40` — QR code local e `copiar`

## Testes
- `apps/web/test/logica.test.ts` — CRC do exemplo do Banco Central e código bem formado
- `apps/web/test/componentes.test.tsx` — `/apoie` com e sem Pix, Sponsors e afiliado; link do rodapé; botão do topo escondido sem apoio (só o `Cabecalho`)
- `apps/web/test/textos.test.ts` — "em breve" só na página Apoie
- Sem teste: `FaixaApoio`, o botão de apoio do `Terminal`, a janela, o carregamento sob demanda do QR e os afiliados da gaveta.

## Falhas conhecidas
- `.github/FUNDING.yml` aponta para `/apoie`, que hoje só mostra "em breve".
- A transparência diz sem condição que as doações são pelo GitHub Sponsors e por Pix (`apps/web/src/features/legal/transparencia.ts:15` e `:42`), mesmo com os dois desligados.
- A chave Pix não é validada (`apps/web/src/lib/config.ts:55`, `apps/web/src/features/apoio/pix.ts:33`): chave errada gera um BR Code sem erro na tela.
- A mensagem "O apoio ainda não foi configurado." (`apps/web/src/features/apoio/DialogoApoio.tsx:65`) não aparece na prática: todo botão que abre a janela exige `temApoio`.
