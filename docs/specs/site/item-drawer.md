# Gaveta do item

> Estado: pronto · Área: site

## O que faz
Painel lateral com tudo sobre um item: o que faz, se roda no PC, segurança, sinais do GitHub, ficha e script.
Abre pelo cartão do item ou por link.

## Regras
R1. Abre com clique no cartão, em um nome de item dentro de outra tela, ou com `?item=<id>` na URL.
R2. Id fora do catálogo não abre nada.
R3. Abrir a gaveta pelo clique não muda a URL. `?item=` não é tirado da URL depois de abrir, nem ao fechar.
R4. Ao abrir: recebe o foco, prende o Tab, trava a rolagem da página. Esc (ouvido no `document`) ou clique fora fecham. O foco volta a quem abriu.
R5. Trocar de item dentro da gaveta volta a rolagem ao topo.
R6. Ordem do conteúdo: tags e selo, nome, repositório, resumo, poderes, prévia, vídeos, aviso de uso avançado, ambientes, marcas, veredito, afiliados, ações, um clique, "Já tenho", segurança, confiança, ficha, script, comentários.
R7. "Plugar" liga e desliga o item no setup. Grava só o id do item em `setup`. O aviso cita as dependências que ainda não estão no setup; elas entram depois, quando o setup é resolvido (`resolver`).
R8. "Já tenho" liga e desliga o item em `have`, com aviso. É a única fonte de "instalado" no site, fora os computadores da conta. Item em `have` sai da lista do instalador, salvo com `incl` ligado.
R9. Veredito: o link "ajustar meu PC" só aparece em item `app` ou que herda requisito de outro. Ele abre a janela do PC (um `<dialog>` nativo) por cima da gaveta.
R10. Afiliados: só em item `app` com veredito `no` ou `slow`, e só com link no config. Sempre com `rel="sponsored"` e o aviso. O aviso é `avisoEn` em inglês, senão `aviso`, senão o texto padrão.
R11. Em inglês, só o link de nuvem aparece. A loja de peças é do Brasil.
R12. Confiança: estrelas, contribuidores, último push, criação, apoio, licença e a descrição da licença. Item `house` mostra o aviso "feito pela casa".
R13. Ficha: tipo, categorias, nível, sistemas, placa, memória, modelos, pré-requisitos, dependências, quem usa, como usar e nota. Dependências e "quem usa" são botões que trocam o item da gaveta.
R14. Comentários (giscus): só com os quatro campos do config. O script do `giscus.app` só carrega no clique. Cada item usa o termo fixo `pacote:<id>`, com `strict`, `loading` lazy, tema `preferred_color_scheme` e `lang` `pt` ou `en` conforme o idioma. Antes do clique há um link para as Discussions do repositório do giscus.
R15. Um clique só aparece com o agente publicado. Oferece Instalar e Remover do item, mesmo com o item fora de `have`.
R16. A busca de peça só existe em item com `req.r`. Com `amazonTag`, vira busca na Amazon; sem ela, usa `lojaPecas.url`. Nunca os dois.
R17. "Projeto novo" aparece com menos de `LIMITE_ESTRELAS` estrelas (`limiteEstrelas` do catálogo, padrão 500). "Parado" aparece com último push há mais de 365 dias. Os dois só aparecem na confiança quando o item não tem selo.
R18. Script: o seletor Windows/Mac grava `os` no estado global. Muda o script e o "como usar" da ficha.
R19. Cabeçalho com o botão fechar e o link `github.com/<repo>`. Nas ações, o botão "GitHub" leva ao mesmo endereço.

## Arquivos
- `apps/web/src/features/gaveta/GavetaItem.tsx:34` — conteúdo
- `apps/web/src/features/gaveta/GavetaProvider.tsx:16` — abrir e fechar
- `apps/web/src/components/Gaveta.tsx:33` — foco, Tab e Esc
- `apps/web/src/features/setup/useSetup.ts:13` — plugar
- `apps/web/src/features/gaveta/JaTenho.tsx:15` — "Já tenho"
- `apps/web/src/features/gaveta/Afiliados.tsx:17` — afiliados
- `apps/web/src/features/gaveta/Confianca.tsx:12` — sinais do GitHub
- `apps/web/src/features/gaveta/FichaItem.tsx:24` — ficha
- `apps/web/src/features/gaveta/Comentarios.tsx:15` — giscus
- `apps/web/src/features/layout/EfeitosDeUrl.tsx:49` — `?item=`

## Testes
- `apps/web/test/selo.test.tsx` — `?item=` abre a gaveta
- `apps/web/test/componentes.test.tsx` — uso avançado, giscus ligado e desligado
- Sem teste de foco, Tab e Esc, plugar, "Já tenho", afiliados, confiança, ficha e script.

## Falhas conhecidas
- Não dá para copiar o link de um item aberto: a URL não acompanha a gaveta. `apps/web/src/features/gaveta/GavetaProvider.tsx:16`
- Recarregar a página reabre o item do `?item=` antigo, mesmo depois de fechar a gaveta ou trocar de item: fechar não limpa a URL. `apps/web/src/features/gaveta/GavetaProvider.tsx:19`, `apps/web/src/features/layout/EfeitosDeUrl.tsx:49-50`
- Com a janela do PC aberta por cima da gaveta, Esc fecha as duas de uma vez: o `keydown` sobe do `<dialog>` ao `document`, onde a gaveta o ouve. `apps/web/src/components/Gaveta.tsx:40-44`, `apps/web/src/components/Dialogo.tsx:28`
