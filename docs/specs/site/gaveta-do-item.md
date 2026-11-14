# Gaveta do item

> Estado: pronto · Área: site

## O que faz
Painel lateral com tudo sobre um item: o que faz, se roda no PC, segurança, sinais do GitHub, ficha e script.
Abre pelo cartão do item ou por link.

## Regras
R1. Abre com clique no cartão, em um nome de item dentro de outra tela, ou com `?item=<id>` na URL.
R2. Id fora do catálogo não abre nada.
R3. Abrir a gaveta pelo clique não muda a URL. `?item=` não é tirado da URL depois de abrir.
R4. Ao abrir: recebe o foco, prende o Tab, trava a rolagem da página. Esc ou clique fora fecham. O foco volta a quem abriu.
R5. Trocar de item dentro da gaveta volta a rolagem ao topo.
R6. Ordem do conteúdo: tags e selo, nome, repositório, resumo, poderes, prévia, vídeos, aviso de uso avançado, ambientes, marcas, veredito, afiliados, ações, um clique, "Já tenho", segurança, confiança, ficha, script, comentários.
R7. "Plugar" liga e desliga o item no setup.
R8. "Já tenho" grava em `have`. É a única fonte de "instalado" no site, fora os computadores da conta.
R9. Veredito: o link "ajustar meu PC" só aparece em item `app` ou que herda requisito de outro.
R10. Afiliados: só em item `app` com veredito `no` ou `slow`, e só com link no config. Sempre com `rel="sponsored"` e o aviso.
R11. Em inglês, só o link de nuvem aparece. A loja de peças é do Brasil.
R12. Confiança: estrelas, contribuidores, último push, criação, apoio e licença. "Projeto novo" e "parado" só aparecem aqui quando o item não tem selo.
R13. Ficha: tipo, categorias, nível, sistemas, placa, memória, modelos, pré-requisitos, dependências, quem usa, como usar e nota.
R14. Comentários (giscus): só com os quatro campos do config. O script do `giscus.app` só carrega no clique. Cada item usa o termo fixo `pacote:<id>`.
R15. Um clique só aparece com o agente publicado.

## Arquivos
- `apps/web/src/features/gaveta/GavetaItem.tsx:34` — conteúdo
- `apps/web/src/features/gaveta/GavetaProvider.tsx:16` — abrir e fechar
- `apps/web/src/components/Gaveta.tsx:33` — foco, Tab e Esc
- `apps/web/src/features/gaveta/JaTenho.tsx:15` — "Já tenho"
- `apps/web/src/features/gaveta/Afiliados.tsx:17` — afiliados
- `apps/web/src/features/gaveta/Confianca.tsx:12` — sinais do GitHub
- `apps/web/src/features/gaveta/Comentarios.tsx:13` — giscus
- `apps/web/src/features/layout/EfeitosDeUrl.tsx:49` — `?item=`

## Testes
- `apps/web/test/selo.test.tsx` — `?item=` abre a gaveta
- `apps/web/test/componentes.test.tsx` — uso avançado, giscus ligado e desligado
- Sem teste de foco, Tab e Esc.

## Falhas conhecidas
- Não dá para copiar o link de um item aberto: a URL não acompanha a gaveta. `apps/web/src/features/gaveta/GavetaProvider.tsx:16`
