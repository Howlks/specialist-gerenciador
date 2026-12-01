# Meu setup

> Estado: pronto · Área: site

## O que faz
Mostra o que a pessoa plugou, com as dependências, separado por onde funciona.
O painel ao lado leva à instalação: o gerenciador, os avisos e os scripts.

## Regras
R1. Plugar e desplugar um item (`alternar`) grava em `setup` e mostra um aviso. Ao plugar, o aviso cita as dependências diretas (`deps`) que ainda não estavam no setup.
R2. As dependências são resolvidas pelo pacote core: cada uma entra antes de quem precisa dela.
R3. Grupos: Claude Code no PC (item sem `app`), programas (`app`), Claude no navegador (`chat`) e Claude Code na web (`ccweb`). Um item pode aparecer em mais de um.
R4. O cabeçalho mostra o total com dependências e quantos já estão instalados.
R5. "Limpar" esvazia o setup sem confirmação e fecha a caixa de compartilhar. "Desfazer" aparece na tela vazia e vale só até sair da página.
R6. Peso no contexto: soma o campo `ctx` dos itens com `ccpc` e sem `app`. Até 4 é leve, até 8 é médio, acima é pesado. O medidor vai de 4 a 100%, numa escala de 12.
R7. O medidor de peso só aparece com algum item que não seja programa.
R8. O que vai para o instalador: tudo menos o instalado. A caixa "incluir instalados" (`incl`) põe de volta.
R9. Avisos do painel: uso avançado, selo `risco`, não roda no PC, roda devagar, sem versão para o sistema, baixa modelos grandes.
R10. Cartão do gerenciador: sem o agente publicado (`app.agente.url` vazio), não aparece. No celular (`pc.os` ou navegador `mobile`), mostra só a nota `app.mobile`. No computador, mostra o comando de instalação, "Abrir o gerenciador" e, com itens a instalar, o botão "instalar" de um clique.
R11. Os scripts ficam fechados quando o agente está publicado e abertos quando não está.
R12. A régua no rodapé aparece nas páginas do grupo `(site)` com o setup não vazio, menos em `/setup`. Mostra até 12 tomadas, "+N" para o resto e o total com dependências. As páginas legais e a de página não encontrada não têm régua.
R13. O cabeçalho mostra, ao lado do link, quantos itens foram escolhidos (sem dependências), quando há algum.
R14. Com a conta ligada, o setup sincroniza 2 s depois de cada mudança, inclusive o "Limpar"; o "Desfazer" grava de novo (ver [site-google-account.md](site-google-account.md)).
R15. Pacote, código, link e "Ache o seu pack" entram por `adicionar`: id desconhecido ou repetido fica fora. O aviso conta os novos ou diz `toast.already`, sem citar dependências.
R16. Na linha, o X de desplugar só aparece no item escolhido. Uma dependência puxada por outro item não sai sozinha e mostra de quem é.
R17. "Compartilhar" mostra o código do setup (`codigoDoSetup`, com o prefixo da marca).
R18. O link "Abrir o gerenciador" leva ao endereço do gerenciador sem itens, ao `linkInstalar` com até 30 itens e ao `linkSetup` (código) acima de 30.
R19. Com o setup vazio, o painel mostra só o cartão do gerenciador, sem itens.
R20. Scripts: "Baixar" e "Copiar" só funcionam com o termo aceito. A caixa mostra o seletor de sistema, os pré-requisitos do sistema e a prévia do script. Sem nada a instalar, mostra `set.allInst` no lugar dos botões.

## Arquivos
- `apps/web/src/features/setup/useSetup.ts:13` — plugar, adicionar e trocar tudo
- `apps/web/src/features/setup/resolver.ts:30` — peso no contexto
- `apps/web/src/features/setup/resolver.ts:41` — o que vai para o instalador
- `apps/web/src/features/setup/MeuSetup.tsx:62` — limpar, desfazer e compartilhar
- `apps/web/src/features/setup/GruposSetup.tsx:23` — grupos
- `apps/web/src/features/setup/LinhaSetup.tsx:89` — desplugar pela linha
- `apps/web/src/features/setup/PainelInstalar.tsx:17` — avisos e painel
- `apps/web/src/features/setup/Scripts.tsx:37` — scripts e termo
- `apps/web/src/features/app/CartaoApp.tsx:40` — cartão do gerenciador
- `apps/web/src/features/layout/Regua.tsx:16` — régua, montada só em `apps/web/src/features/layout/Moldura.tsx:45`
- `apps/web/src/features/layout/Cabecalho.tsx:40` — contagem no cabeçalho

## Testes
- `apps/web/test/componentes.test.tsx` — título vazio, grupos, termo antes do download, plugar pelo cartão
- `apps/web/test/logica.test.ts` — dependências antes, instalados fora, links do app
- Sem teste: o cartão do gerenciador no setup (R10), a régua (R12), Limpar e Desfazer (R5).

## Falhas conhecidas
- O peso no contexto é a soma de um campo manual do catálogo, não uma medida de tokens.
- suspeita: no celular com o agente publicado, os scripts vêm fechados mesmo sem cartão do gerenciador. `apps/web/src/features/setup/PainelInstalar.tsx:94` usa `useTemApp`, que não olha o celular; `useNoCelular` existe em `apps/web/src/features/app/useTemApp.ts:20`.
