# Selo de segurança e selo de README

> Estado: parcial · Área: site

## O que faz
Mostra o selo de segurança de cada item, com as verificações e os achados da checagem diária.
Também gera o selo "Instalar com Specialist Agent" para o README de outros projetos.
O site só mostra: quem calcula é `scripts/seguranca.mjs` (spec de operação).

## Regras
### Selo de segurança
R1. Níveis: `ok`, `atencao`, `risco`. Item sem `seg` não mostra selo.
R2. A revisão da curadoria (`seg.revisado.nivel`) vence a checagem automática.
R3. O selo aparece no cartão do item, na gaveta e no resultado do "Ache o seu pack".
R4. A dica do selo traz o resumo, a data da checagem e se a curadoria revisou.
R5. Seção da gaveta: resumo com data e commit curto (7 caracteres), nota da curadoria, achados, "bom saber" e as 8 verificações.
R6. Achado de nível `info` vai em "bom saber" e não muda o selo.
R7. Verificação: `ok`, falhou ou não se aplica. "Oficial" sem selo conta como não se aplica.
R8. O arquivo do achado aparece. Trecho de código e linha nunca chegam ao site.
R9. Item em `risco`: aviso no cartão do pack e no painel do Meu setup; 5 pontos a menos no "Ache o seu pack".
R10. O filtro `seg` do Explorar usa o nível já com a revisão.
R11. O selo é informativo. Nenhum botão do site é bloqueado por causa dele.
R12. As páginas `/seguranca` e `/security` explicam as 8 verificações e os 22 avisos com os mesmos textos dos selos.

### Selo de README (`/selo`)
R13. Duas imagens SVG próprias: `/selo/instalar.svg` e `/selo/install.svg`.
R14. O trecho sai em Markdown ou HTML, para um item ou um pack.
R15. O selo leva a `/explorar?item=<id>` ou `/packs?pack=<id>`, com `&lang=en` no inglês. Nunca a um link que instala.
R16. O idioma do selo segue o da página até a pessoa escolher outro.

## Arquivos
- `apps/web/src/features/seguranca/seguranca.ts:19` — nível com a revisão
- `apps/web/src/features/seguranca/SeloSeguranca.tsx:8` — selo
- `apps/web/src/features/seguranca/SecaoSeguranca.tsx:33` — seção da gaveta
- `apps/web/src/features/legal/seguranca.ts` — página de segurança
- `apps/web/src/features/selo/trechos.ts:17` — trecho do selo de README
- `apps/web/src/features/selo/Selo.tsx:37` — página `/selo`

## Testes
- `apps/web/test/logica.test.ts` — a revisão vence a checagem
- `apps/web/test/textos.test.ts` — 8 verificações e 22 avisos com os mesmos ids da checagem
- `apps/web/test/legal.test.ts` — página de segurança
- `apps/web/test/selo.test.tsx` — trecho, imagens, página e `?item=`

## Falhas conhecidas
- A página de segurança promete que "quem já tem recebe um aviso no app". O gerenciador só mostra a faixa de itens de risco na tela Instalados; não há notificação. `apps/web/src/features/legal/seguranca.ts:99`
- O commit mostrado é o que foi varrido, não o que será instalado: a instalação pega o HEAD.
- 82 dos 144 itens não têm o conteúdo varrido (tipos `app`, `lib` e `cli`).
