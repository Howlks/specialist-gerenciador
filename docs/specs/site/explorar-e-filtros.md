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
R5. Busca: sem acento, nos dois idiomas. Erro de digitação só em termo com 4 letras ou mais (1 erro; 2 erros com 8 letras ou mais).
R6. Parâmetros da URL: `q`, `ordem`, `emin`, `emax`, `contrib`, `dias`, `cabe`, `novos`, `apoio`, e por grupo `tipo`, `ia`, `uso`, `cat`, `onde`, `so`, `placa`, `lic`, `seg`, `midia`, `ling`, `tam`, `rede`, `conta`, `estado`.
R7. Limites na leitura: `q` até 120 caracteres; 40 valores por grupo; cada valor no formato `^[\w.+#?-]{1,40}$`. Valor desconhecido de grupo fixo é descartado.
R8. Ao abrir: a URL manda. Sem filtro na URL, vale o salvo, que também é escrito na URL.
R9. Cada mudança troca a URL com `replaceState`, sem passo no histórico.
R10. Salvo em `f = { v: 2, p }`, onde `p` é a query sem a busca. O formato antigo é convertido.
R11. "Limpar" zera a busca e os filtros e mantém a ordem.
R12. "Copiar link" copia `location.href`.
R13. "Cabe no meu PC" tira o item com veredito `no` ou que pede mais disco que o livre informado.
R14. Grupos longos (`cat`, `licenca`, `linguagem`) só mostram valores com resultado ou marcados.
R15. Em tela de até 880 px, o painel de filtros começa fechado.
R16. Estado `instalado`: item marcado "Já tenho" ou instalado em algum computador da conta.

## Arquivos
- `packages/core/src/filtros.ts:437` — `falhas`, a regra de cada filtro
- `packages/core/src/filtros.ts:290` — `casa`, a busca com erro de digitação
- `packages/core/src/filtros.ts:571` — `deParams`, leitura da URL
- `apps/web/src/features/explorar/useFiltros.ts:26` — URL e filtro salvo
- `apps/web/src/features/explorar/filtros.ts:16` — conversão do filtro antigo
- `apps/web/src/features/explorar/Explorar.tsx:37` — contexto da pessoa (PC, instalado)
- `apps/web/src/features/explorar/PainelFiltros.tsx` — painel

## Testes
- `apps/web/test/explorar.test.tsx` — lista, URL, contagens, filtro do link, filtro salvo
- `apps/web/test/logica.test.ts` — busca, filtro salvo, contagem de escondidos
- `apps/web/test/componentes.test.tsx` — contagem de escondidos com busca vazia

## Falhas conhecidas
- Grupo fechado por padrão não abre quando o filtro chega pelo link ou pelo salvo. O estado aberto é calculado antes de o filtro carregar. `apps/web/src/features/explorar/PainelFiltros.tsx:24`
- O valor `atualizar` do grupo `estado` nunca casa: o site só informa `instalado` ou nada. `apps/web/src/features/explorar/Explorar.tsx:52`
- O teste "a conta de projetos novos escondidos some" estourou os 5 s no Windows com a máquina ocupada. `apps/web/test/componentes.test.tsx:128` (suspeita: lentidão, não defeito)
