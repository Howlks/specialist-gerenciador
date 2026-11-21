# Nota de qualidade por avaliação

> Estado: planejado · Área: núcleo

## O que faz

Cada skill do catálogo ganha uma nota medida: a mesma tarefa roda sem e com a skill, e a nota mostra o acerto e os tokens gastos nas duas. Ela aparece na gaveta do item, no site e no gerenciador, e serve de filtro e de ordem. Parte da prévia "sem e com" (`site/previa-e-videos.md`), que existe no código e que nenhum item preenche. Esta spec cobre o formato, a conferência, a tela, o filtro e a ordem. O arquivo de avaliações é escrito pela curadoria, na máquina dela, e entra por PR; o script que roda as avaliações fica fora (veja "Falhas conhecidas").

## Regras

**Dados**
R1. Entrada nova e opcional: `data/avaliacoes.json`, `{ "versao": 1, "itens": { "<id do item>": <avaliação> } }`. Sem o arquivo vale `{ versao: 1, itens: {} }`. Muda `operacao/pipeline-de-dados.md` R1 e R14.
R2. Cada item tem uma só avaliação, com um só modelo (medida nova com outro modelo troca o objeto inteiro). A avaliação tem só estes campos; campo desconhecido é erro. `tarefa` e `tarefaEn`: 20 a 500 letras (como `site/previa-e-videos.md` R3). `modelo`: 1 a 80 letras. `avaliadoEm`: AAAA-MM-DD. `commit`: 40 caracteres hex minúsculos, como `seg.commit` (`planejado/seguranca-fase-2.md` R1 e R16). `rodadas`: inteiro de 5 a 100. `sem` e `com`: cada um com `acerto` (inteiro de 0 a 100: % dos critérios cumpridos, média das rodadas) e `tokens` (inteiro maior que 0: média de entrada mais saída por rodada).
R3. A chave tem de ser o `id` de um item do catálogo com `kind` `skill`. Chave de outro id ou de outro tipo é erro. Os erros entram na lista de `Dados parados` e nada é gravado (`operacao/pipeline-de-dados.md` R3).
R4. `data/catalogo.json` com `nota` num item ou num pack é erro: a nota só vem de `data/avaliacoes.json`. Muda `operacao/validacao-do-catalogo.md`.
R5. O build põe em cada item avaliado o campo `nota`: os campos da avaliação mais `ganho` = `com.acerto` menos `sem.acerto` (inteiro de -100 a 100, nunca escrito à mão). Item sem avaliação sai sem `nota`; pack nunca tem. Muda `nucleo/catalogo-formato.md` R5 e `operacao/pipeline-de-dados.md` R4.
R6. `notaDoItem(item)` (núcleo) devolve a `nota` só quando `ganho` é inteiro de -100 a 100 e `sem` e `com` têm `acerto` e `tokens` numéricos. Senão devolve `null`, sem erro: um catálogo baixado passa só pela validação do núcleo.

**Filtro e ordem**
R7. Os atributos de um item ganham `nota` (`number | null`): o `ganho` de `notaDoItem`, ou `null`. O de um pack é sempre `null`. Muda `nucleo/filtros-e-busca.md` R5.
R8. `Filtro` ganha `notaMin`, fora dos grupos, padrão 0 (desligado). Com `notaMin` maior que 0, só passa item com `nota` maior ou igual a ele; item sem nota e pack saem. Conta em `filtrosAtivos`. Muda `nucleo/filtros-e-busca.md` R3.
R9. Na URL é o parâmetro `nota`. `deParams` arredonda; zero, negativo ou inválido vira 0; o teto é 100. `paraParams` só grava com valor maior que 0, e `temFiltroNaUrl` o conta. Muda `nucleo/filtros-e-busca.md` R9 e R17 e `site/explorar-e-filtros.md` R6.
R10. Ordem nova `nota`, depois das ordens que já existem quando esta spec for construída: maior `nota` primeiro, item sem nota no fim, desempate por estrelas. Nome: "Maior nota" e "Highest score". Muda `nucleo/filtros-e-busca.md` R4 e R16.
R11. A página Packs não oferece a ordem `nota` nem o filtro de nota (`site/packs.md`). Explorar e Descobrir oferecem os dois; o filtro tem os passos 0 (qualquer), 10, 25 e 50, e um valor da URL fora dos passos vale.

**Telas**
R12. Gaveta do site: com `nota`, depois da prévia vem a seção "Nota medida", no mesmo nível de título (muda `site/gaveta-do-item.md` R6). Ela mostra a `tarefa` (a `tarefaEn` em inglês); as linhas "Sem a skill" e "Com a skill", cada uma com acerto (`n%`) e tokens; o `ganho` com sinal ("+35 pontos"); a variação de tokens, (`com` menos `sem`) ÷ `sem` em % inteiro e com sinal; e "N rodadas, modelo, data". Os textos saem em português e em inglês.
R13. Item `skill` sem `nota`: a seção diz "Ainda sem nota medida." Item de outro tipo sem `nota`: nenhuma seção.
R14. Com `nota.commit` diferente de `seg.commit`, a seção traz o aviso "A skill mudou depois desta medida". A nota segue valendo no filtro e na ordem. Sem `seg.commit`, não há aviso.
R15. Gerenciador: a parte do catálogo da gaveta mostra a mesma seção depois da prévia, com R12 a R14 (muda `gerenciador/gaveta-e-midia.md` R10).
R16. Mostrar, filtrar e ordenar pela nota não faz pedido de rede nem grava nada na máquina: os números vêm do catálogo carregado.
R17. `previa` e `nota` não dependem uma da outra: com uma, sem a outra ou com as duas, cada seção aparece por si, mesmo com tarefas diferentes (`site/previa-e-videos.md` R1 a R8 seguem como estão).

**Origem e alcance**
R18. O build só lê `data/avaliacoes.json`: não chama modelo nem faz pedido de rede por causa das avaliações, e nada é coletado da pessoa.
R19. Duas avaliações com a mesma `tarefa` valem: uma tarefa comum por uso (web, vídeo, jogos) é costume da curadoria, não regra do build.
R20. Um pack nunca recebe `nota`, nem a média dos itens dele, e a nota de um item não depende da `previa`.

## Arquivos

- `data/avaliacoes.json` (novo) — as avaliações; `scripts/avaliacoes.mjs` (novo) — `validarAvaliacoes` (R2, R3) e `montarNota` (R5)
- `scripts/dados.mjs:38` — junta a conferência das avaliações; `:48` — lê o arquivo opcional; `:41` — passa ao catálogo público
- `scripts/catalogo-publico.mjs:34` — põe `nota` em cada item; `scripts/validar.mjs:157` — recusa `nota` no catálogo editado (R4)
- `packages/core/src/nota.ts` (novo) — tipo `Nota`, `notaDoItem` (R6) e a variação de tokens (R12)
- `packages/core/src/filtros.ts:25` — `ORDENS`; `:147` — atributos; `:396` — `Filtro`; `:437` — `falhas`; `:472` — `comparar`; `:524` — `filtrosAtivos`; `:554` e `:571` — URL
- `packages/core/src/filtros-textos.ts:73` — nome da ordem; `:88` — texto do filtro
- `apps/web/src/features/midia/Nota.tsx` (novo) — seção; `apps/web/src/features/gaveta/GavetaItem.tsx:65` — onde entra, depois da `Previa`
- `apps/web/src/features/explorar/PainelFiltros.tsx:111` — filtro; `apps/web/src/features/packs/Packs.tsx:77` — tira a ordem `nota`
- `apps/gerenciador/src/interface/src/features/midia/Midia.tsx:13` — seção; `.../drawer/CatalogDetails.tsx:39` — onde entra; `.../discover/DiscoverScreen.tsx:175` — filtro
- `apps/web/src/lib/catalogo/tipos.ts:115` e `apps/gerenciador/src/shared/catalog.ts:51` — campo `nota?` do item

## Testes

- **Dados (R1 a R6, R18 a R20):** `apps/web/test/dados.test.ts` — avaliação válida vira `nota` com `ganho`; sem o arquivo nada muda; duas avaliações com a mesma `tarefa` passam; nenhum pedido de rede na geração; pack sem `nota`; campo extra, `rodadas` 4, `acerto` 101, chave de item que não é `skill` e `nota` à mão no catálogo derrubam `gerarDados`. `packages/core/test/nota.test.ts` (novo) — `notaDoItem` com `nota` torta devolve `null`.
- **Filtro e ordem (R7 a R11):** `packages/core/test/nota.test.ts` (novo) — `notaMin`, URL de ida e volta com teto 100, ordem com item sem nota no fim, pack sem nota; `packages/core/test/filtros.test.ts:204` já cobre o nome da ordem nos dois idiomas. `apps/web/test/explorar.test.tsx` — Packs sem a ordem.
- **Telas (R12 a R17):** `apps/web/test/midia.test.tsx` — seção, vazio de `skill`, aviso de commit, sem pedido de rede; `apps/gerenciador/tests/interface/midia.test.tsx` — a mesma seção.

## Falhas conhecidas

- Nenhum item nem pack tem `previa` e a pasta `apps/web/public/previas/` não existe: o "sem e com" só mostra o vazio (`apps/web/src/features/midia/Previa.tsx:21`).
- `validarCatalogo` não recusa campo desconhecido no item: um `nota` escrito à mão passaria hoje (`scripts/validar.mjs:157-179`).
- Descobrir lista todas as `ORDENS` (`apps/gerenciador/src/interface/src/features/discover/DiscoverScreen.tsx:151`) e Packs só tira `novos` (`apps/web/src/features/packs/Packs.tsx:77`): sem R11, a ordem nova apareceria em Packs, onde todos empatam.
- `ctx` (0 a 4) é um palpite escrito à mão, não uma medida, e o site o soma como "Peso no Claude" (`apps/web/src/features/setup/resolver.ts:31`). Não é o `tokens` da nota.
- `seg.commit` é o commit varrido, não o que a pessoa instala (`scripts/seguranca-regras.mjs:145`; `nucleo/catalogo-formato.md`, Falhas): o aviso de R14 pode errar, menos nos itens `repo` e `skilldir`, que `planejado/seguranca-fase-2.md` R2 instala nesse commit.
- Dos 12 itens `skill`, 5 não são "uma skill" que se liga e desliga: `threejs-game`, `phaser` e `ctf-skills` instalam `--skill '*'` (`data/catalogo.json:1842`, `:6206`, `:7510`), `addy-skills` instala um marketplace (`:5464`) e `reverse-api` é um CLI instalado por `uv tool` (`:7270`). A curadoria decide quais deles recebem avaliação; sem avaliação o item mostra "Ainda sem nota medida." (R13).
- Fora desta spec: o script que roda as avaliações (`scripts/avaliar.mjs`), com a conta de modelo de quem executa, a escolha da tarefa comum por uso, a correção do acerto (script de checagem por tarefa onde der; modelo juiz diferente do avaliado nos outros casos) e o registro da rodada (saída e critérios) com link na seção (sem spec dona ainda: "Rodar avaliações"). Fica desligado por padrão atrás de uma configuração, com o passo de ligar descrito lá.
- Fora desta spec: o uso da nota pelo conselheiro e por `achar_skills` (`planejado/conselheiro.md`).
- Fora desta spec: a nota por modelo, a medida na máquina da pessoa e um selo no cartão da lista (sem spec dona ainda).
