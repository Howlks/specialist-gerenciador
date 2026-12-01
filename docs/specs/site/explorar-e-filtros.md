# Explorar e filtros

> Estado: pronto · Área: site

## O que faz
Lista os itens do catálogo com busca, 15 grupos de filtro, faixas, ordem e contagens.
A regra é a do pacote core, a mesma do gerenciador. O filtro vai para a URL e fica salvo no navegador.

## Regras
R1. Grupos: `tipo`, `alvo`, `uso`, `cat`, `env`, `so`, `gpu`, `licenca`, `seg`, `midia`, `linguagem`, `tamanho`, `rede`, `acesso`, `estado`. Valores do mesmo grupo somam; grupos diferentes se cruzam.
R2. Fora dos grupos: "cabe no meu PC", estrelas mínimo e máximo, contribuidores, dias desde o último push, aceita apoio e "projetos novos".
R3. Ordens: `relevancia`, `estrelas`, `atualizado`, `tamanho`, `nome`, `contrib`, `novos`.
R4. Item com menos estrelas que `limiteEstrelas` (500) fica escondido. A tela mostra quantos e um botão para mostrar.
R5. Busca: sem acento, nos dois idiomas. Casa a palavra igual, o começo da palavra e, com 3 letras ou mais, um trecho dela. Erro de digitação só em termo com 4 letras ou mais (1 erro; 2 erros com 8 letras ou mais), na palavra inteira ou no começo dela.
R6. Parâmetros da URL: `q`, `ordem`, `emin`, `emax`, `contrib`, `dias`, `cabe`, `novos`, `apoio`, e por grupo `tipo`, `ia`, `uso`, `cat`, `onde`, `so`, `placa`, `lic`, `seg`, `midia`, `ling`, `tam`, `rede`, `conta`, `estado`.
R7. Limites na leitura: `q` até 120 caracteres; 40 valores por grupo; cada valor no formato `^[\w.+#?-]{1,40}$`. Valor desconhecido de grupo fixo é descartado; `?` (não informado) é aceito.
R8. Ao abrir: a URL manda quando tem qualquer chave de filtro, mesmo com todos os valores inválidos; aí o salvo é ignorado. Sem chave de filtro na URL, vale o salvo, que também é escrito na URL.
R9. Cada mudança troca a URL com `replaceState`, sem passo no histórico. Os outros parâmetros da página (como `lang` e `item`) ficam.
R10. Salvo em `f = { v: 2, p }`, onde `p` é a query sem a busca. Só grava quando `p` muda: digitar a busca não regrava. O formato antigo é convertido.
R11. "Limpar" zera a busca e os filtros e mantém a ordem. Ele e "Copiar link" só aparecem com filtro ligado ou busca. A lista vazia mostra outro "Limpar".
R12. "Copiar link" copia `location.href` e avisa com um toast.
R13. "Cabe no meu PC" tira o item com veredito `no` ou que pede mais disco que o livre informado.
R14. Grupos longos (`cat`, `licenca`, `linguagem`) só mostram valores com resultado ou marcados.
R15. O painel de filtros sai aberto no HTML. No navegador, fecha em tela de até 880 px e reabre se a tela passar disso.
R16. Estado `instalado`: item marcado "Já tenho" ou instalado em algum computador da conta.
R17. Desempate: `relevancia`, `atualizado`, `tamanho`, `contrib` e `novos` desempatam por estrelas. Tamanho desconhecido vai para o fim. `nome` compara no idioma da página.
R18. Pontos da busca: cada termo vale a melhor nota entre os campos, com peso 3 no nome, 2 nas etiquetas e 1 no texto. Termo que não casa em nenhum campo tira o item.
R19. Números da URL: arredondados; zero, negativo ou inválido vira 0. Teto: `emin` e `emax` 10.000.000, `contrib` 100.000, `dias` 3650. Valor fora dos passos do painel vale (`dias=45`).
R20. Conta de cada valor: as entradas que passam em tudo ou só falham no próprio grupo. As faixas de estrelas respeitam o máximo escolhido.
R21. Grupos abertos de início: `tipo`, `alvo`, `uso` e `so`. Os outros abrem quando já têm valor marcado ao montar.
R22. Grupo fixo mostra `?` quando algum item não informa o dado.
R23. Com o PC não conhecido, o painel mostra o link para ajustá-lo.
R24. Os Packs usam o mesmo painel sem salvar no navegador, sem esconder novos e sem a marca "projetos novos" (ver [packs.md](packs.md)).

## Arquivos
- `packages/core/src/filtros.ts:437` — `falhas`, a regra de cada filtro
- `packages/core/src/filtros.ts:290` e `:308` — `casa` e `criarPontuador`, a busca
- `packages/core/src/filtros.ts:490` — `filtrar`, contagens e ordem
- `packages/core/src/filtros.ts:571` e `:598` — `deParams` e `temFiltroNaUrl`, leitura da URL
- `apps/web/src/features/explorar/useFiltros.ts:26` — URL e filtro salvo
- `apps/web/src/features/explorar/filtros.ts:16` — conversão do filtro antigo
- `apps/web/src/features/explorar/Explorar.tsx:37` — contexto da pessoa (PC, instalado) e tela
- `apps/web/src/features/explorar/PainelFiltros.tsx` — painel

## Testes
- `packages/core/test/filtros.test.ts` — grupos, busca, contagens, ordens, URL, cabe, estado e disco
- `apps/web/test/explorar.test.tsx` — lista, URL, contagens, filtro do link, filtro salvo
- `apps/web/test/logica.test.ts` — busca, filtro salvo, contagem de escondidos
- `apps/web/test/componentes.test.tsx` — contagem de escondidos com busca vazia
- R15 sem teste: o setup devolve `matches` falso (`apps/web/test/preparar.ts:15`).

## Falhas conhecidas
- Grupo fechado por padrão não abre quando o filtro chega pelo link ou pelo salvo. O estado aberto é calculado antes de o filtro carregar. `apps/web/src/features/explorar/PainelFiltros.tsx:24`
- O valor `atualizar` do grupo `estado` nunca casa: o site só informa `instalado` ou nada. `apps/web/src/features/explorar/Explorar.tsx:52`
- Em tela pequena, o painel aparece aberto e só fecha depois da hidratação. `apps/web/src/features/explorar/Explorar.tsx:79`
