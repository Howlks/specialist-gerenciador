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
R5. Seção da gaveta: resumo com data e commit curto, nota da curadoria (`notaEn` no inglês, quando existe), achados, "bom saber", as 8 verificações e um link para a página de segurança no idioma atual. O commit curto são os 7 primeiros caracteres e só aparece quando o commit tem de 7 a 40 caracteres hex.
R6. Achado de nível `info` vai em "bom saber" e não muda o selo.
R7. Verificação: `ok`, falhou ou não se aplica. "Oficial" sem selo conta como não se aplica. Verificação com id fora das 8 é descartada.
R8. O arquivo do achado aparece. Trecho de código e linha nunca chegam ao site.
R9. Item em `risco`: aviso no cartão do pack e no painel do Meu setup; 5 pontos a menos no "Ache o seu pack".
R10. O filtro `seg` do Explorar usa o nível já com a revisão.
R11. Item em `risco` (com a revisão) vira uso avançado no build: ganha `avancado: 1` e o texto de risco em pt e en, e sai dos packs comuns. O site mostra a tag e o aviso de "Uso avançado", mas nenhum botão é bloqueado. Revisão para `ok` desfaz isso. Item que já era de uso avançado guarda o próprio texto de risco.
R12. As páginas `/seguranca` e `/security` explicam as 8 verificações com os textos dos selos e os 22 avisos com o texto geral `seg.f.<id>`.

### Selo de README (`/selo`)
R13. Duas imagens SVG próprias: `/selo/instalar.svg` e `/selo/install.svg`.
R14. O trecho sai em Markdown ou HTML, para um item ou um pack.
R15. O selo leva a `/explorar?item=<id>` ou `/packs?pack=<id>`, com `&lang=en` no inglês. Nunca a um link que instala.
R16. O idioma do selo segue o da página até a pessoa escolher outro.

### Textos do selo de segurança na gaveta
R17. O texto do achado usa primeiro a chave do nível (`seg.f.<id>.<nivel>`), depois a geral. Id fora dos 22 cai em `seg.f.outro`, com o id no texto.
R18. Com selo, a seção "Confiança" da gaveta não repete os avisos de projeto novo e parado.
R19. Os textos do selo e do resumo (`seg.h`, `seg.b.*`, `seg.sum.*`, `seg.when`, `seg.whenV`, `seg.revisado`, `seg.link`, `seg.packRisk`, `seg.setRisk`) dizem "Analisado" ("Analyzed") e "análise" ("analysis"), nunca verificado, seguro ou garantido. O aviso de risco que o build grava no item (`risco`, `en.risco`, `scripts/catalogo-publico.mjs:26-27`), o `selo.r3` da página `/selo` e as descrições de `search_catalog` e `get_item` no MCP também falam em "análise de segurança" ("security analysis").

## Arquivos
- `apps/web/src/features/seguranca/seguranca.ts:19` — nível com a revisão, texto do achado, commit curto
- `apps/web/src/features/seguranca/SeloSeguranca.tsx:8` — selo
- `apps/web/src/features/seguranca/SecaoSeguranca.tsx:33` — seção da gaveta
- `apps/web/src/features/gaveta/Confianca.tsx:16` — avisos de novo e parado só sem selo
- `scripts/catalogo-publico.mjs:29` — risco vira uso avançado e sai dos packs comuns
- `apps/web/src/features/avancado/AvisoAvancado.tsx:13` — aviso de uso avançado
- `apps/web/src/features/legal/seguranca.ts` — página de segurança
- `apps/web/src/features/selo/trechos.ts:17` — trecho do selo de README
- `apps/web/src/features/selo/Selo.tsx:37` — página `/selo`

## Testes
- `apps/web/test/logica.test.ts` — a revisão vence a checagem
- `apps/web/test/textos.test.ts` — 8 verificações e 22 avisos com os mesmos ids da checagem
- `apps/web/test/legal.test.ts` — página de segurança: só as 8 verificações, não os 22 avisos
- `apps/web/test/selo.test.tsx` — trecho, imagens, página e `?item=`
- `apps/web/test/textos-e-ci.test.ts` — textos do selo e `selo.r3` sem verificado, seguro nem garantido (R19)
- `tests/test-seguranca.mjs:104` — risco vira uso avançado, sai do pack e a revisão desfaz; o aviso de risco diz "análise" (R19)
- `packages/cli/test/cli.test.ts:39` — `search_catalog` e `get_item` dizem "security analysis" (R19)
- Sem teste: R5 (commit curto, `notaEn`, link), R7 (descarte), R17 e R18.

## Falhas conhecidas
- A página de segurança promete que "quem já tem recebe um aviso no app". O gerenciador só mostra a faixa de itens de risco na tela Instalados; não há notificação. `apps/web/src/features/legal/seguranca.ts:99`
- A página diz "toda semana", mas a rodada agendada é diária (`.github/workflows/seguranca.yml:9`). `apps/web/src/features/legal/seguranca.ts:26`, `:79`; o comentário de `apps/web/src/features/seguranca/seguranca.ts:1` também diz "semanal".
- A página mostra só o texto geral do aviso (`apps/web/src/features/legal/seguranca.ts:12`). Cinco textos por nível que a gaveta mostra não estão nela: `apps/web/src/lib/i18n/textos/seguranca.ts:43`, `:53`, `:61`, `:63`, `:68`.
- O nome do pacote do achado (`pacote`, `falhas`) nunca aparece: a gaveta só mostra o arquivo. `apps/web/src/features/seguranca/SecaoSeguranca.tsx:18`, `scripts/seguranca-regras.mjs:299`
- O resumo de `risco` diz "A análise automática achou um risco" mesmo quando o risco veio só da revisão da curadoria. `apps/web/src/lib/i18n/textos/seguranca.ts:9`, `apps/web/src/features/seguranca/seguranca.ts:38`
- Pack em que todos os itens estão em risco fica igual, com os itens de risco. `scripts/catalogo-publico.mjs:61`
- suspeita: a spec de operação e o comentário de `scripts/catalogo-publico.mjs:24` dizem que no site o item em risco só instala com o aviso aceito; o site só mostra o aviso, sem pedir aceite.
- O commit mostrado é o que foi varrido, não o que será instalado: a instalação pega o HEAD.
- 82 dos 144 itens não têm o conteúdo varrido (tipos `app`, `lib` e `cli`).
