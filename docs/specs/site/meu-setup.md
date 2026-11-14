# Meu setup

> Estado: pronto · Área: site

## O que faz
Mostra o que a pessoa plugou, com as dependências, separado por onde funciona.
O painel ao lado leva à instalação: o gerenciador, os avisos e os scripts.

## Regras
R1. Plugar e desplugar um item grava em `setup` e mostra um aviso. O aviso cita as dependências que vêm junto.
R2. As dependências são resolvidas pelo pacote core: cada uma entra antes de quem precisa dela.
R3. Grupos: Claude Code no PC (item sem `app`), programas (`app`), Claude no navegador (`chat`) e Claude Code na web (`ccweb`). Um item pode aparecer em mais de um.
R4. O cabeçalho mostra o total com dependências e quantos já estão instalados.
R5. "Limpar" esvazia o setup sem confirmação. "Desfazer" aparece na tela vazia e vale só até sair da página.
R6. Peso no contexto: soma o campo `ctx` dos itens com `ccpc` e sem `app`. Até 4 é leve, até 8 é médio, acima é pesado.
R7. O medidor de peso só aparece com algum item que não seja programa.
R8. O que vai para o instalador: tudo menos o instalado. A caixa "incluir instalados" (`incl`) põe de volta.
R9. Avisos do painel: uso avançado, selo `risco`, não roda no PC, roda devagar, sem versão para o sistema, baixa modelos grandes.
R10. Com o agente publicado, o painel mostra o cartão do gerenciador com os itens a instalar.
R11. Os scripts ficam fechados quando há o gerenciador e abertos quando são o único caminho.
R12. A régua no rodapé aparece em todas as páginas menos `/setup`, com até 12 tomadas e o total.
R13. O cabeçalho mostra a contagem de `setup` ao lado do link.
R14. Com a conta ligada, o setup sincroniza (ver [conta-google.md](conta-google.md)).

## Arquivos
- `apps/web/src/features/setup/useSetup.ts:13` — plugar, somar e trocar tudo
- `apps/web/src/features/setup/resolver.ts:30` — peso no contexto
- `apps/web/src/features/setup/resolver.ts:41` — o que vai para o instalador
- `apps/web/src/features/setup/MeuSetup.tsx:62` — limpar e desfazer
- `apps/web/src/features/setup/GruposSetup.tsx:23` — grupos
- `apps/web/src/features/setup/PainelInstalar.tsx:17` — avisos
- `apps/web/src/features/layout/Regua.tsx:12` — régua

## Testes
- `apps/web/test/componentes.test.tsx` — título, grupos, termo antes do download, plugar pelo cartão
- `apps/web/test/logica.test.ts` — dependências antes e instalados fora

## Falhas conhecidas
- O peso no contexto é a soma de um campo manual do catálogo, não uma medida de tokens.
