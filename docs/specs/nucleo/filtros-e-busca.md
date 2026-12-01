# Filtros e busca do catálogo

> Estado: pronto · Área: núcleo

## O que faz

Calcula os atributos de cada item e pack, filtra, conta, ordena e lê o filtro do endereço. O Explorar e a página Packs do site e o Descobrir do gerenciador usam o módulo inteiro. A busca do terminal e a do conector MCP usam só o pontuador.

## Regras

R1. São 15 grupos de filtro (`FACETAS`): `tipo`, `alvo`, `uso`, `cat`, `env`, `so`, `gpu`, `licenca`, `seg`, `midia`, `linguagem`, `tamanho`, `rede`, `acesso`, `estado`.
R2. Valores fixos: `alvo` (`claude-code`, `claude-app`, `cursor`, `codex`, `chatgpt`, `outra`), `uso` (10 valores), `seg` (`ok`, `atencao`, `risco`), `acesso` (`livre`, `claude`, `conta`, `chave`, `pago`), `estado` (`instalado`, `nao`, `atualizar`).
R3. Fora dos grupos: estrelas mínima e máxima, contribuidores, dias desde a última mudança, "cabe no meu PC", "mostrar novos" e "aceita apoio".
R4. São 7 ordens: `relevancia`, `estrelas`, `atualizado`, `tamanho`, `nome`, `contrib`, `novos`.
R5. Os atributos de um item saem de `env`, `kind`, `cats`, `os`, `req`, `gh`, `seg`, `models`, `videos`, `previa`, dos comandos de instalação (`i.c`) e dos packs do tema `reversa`. `usos` e `alvos` acrescentam só valores válidos. `acesso` substitui a dedução só com um valor de `ACESSOS`. `offline` (1, `true`, 0, `false`) substitui a rede. `disco` em GB, vezes 1024, substitui o tamanho.
R6. Conector MCP conta como `cursor` e `codex`. Ganha `chatgpt` só quando os comandos casam com `/--transport (http|sse) \S+ https:\/\//`: uma palavra só entre o transporte e o endereço https.
R6a. Pack: tipos, usos e licenças somam; sistema e placa são o que todos os itens aceitam; segurança e acesso ficam com o pior item.
R7. A busca ignora acento e caixa. Termo com menos de 4 letras não aceita erro de digitação. De 4 a 7 letras aceita distância de edição 1; com 8 letras ou mais, 2. O erro vale na palavra inteira ou no começo dela.
R8. `filtrar` devolve os resultados e as contagens. A conta de um valor é quantas entradas aparecem ao marcar só ele no grupo, com os outros filtros mantidos.
R9. `paraParams` e `deParams` levam o filtro para o endereço e de volta. `temFiltroNaUrl` diz se o endereço tem filtro. Chaves renomeadas: `alvo` vira `ia`, `env` `onde`, `gpu` `placa`, `licenca` `lic`, `linguagem` `ling`, `tamanho` `tam`, `acesso` `conta`.
R10. O terminal e o conector MCP usam só o pontuador (`criarPontuador`), como segunda tentativa depois da busca exata.
R11. Dedução: o uso vem de `cats` pela tabela `CAT_USO`; `local` quando o item tem `models`; `seguranca` quando o item só aparece em packs do tema `reversa`. A placa herda a do item de `req.from`. O tamanho do repositório só conta quando o item não tem `models` e a instalação baixa o próprio repositório. O nível revisado de `seg` vale antes do nível automático.
R12. Pack: a rede é `online` se algum item for. Estrelas e contribuidores somam; último push e criação ficam com o maior valor. O tamanho só soma quando todos os tamanhos são conhecidos. Apoio vale se algum item aceita. Vídeos e prévia do próprio pack entram em `midia`.
R13. Toda palavra da busca precisa casar em algum campo. Pesos: nome 3, etiquetas 2, texto 1. Nota da palavra: igual 1; prefixo 0,9 (0,5 com termo de 1 letra); contém, com 3 letras ou mais, 0,7; erro de digitação 0,6; erro no começo 0,5. Os campos incluem os textos em inglês do catálogo.
R14. Estado: sem a função `estado` no contexto, qualquer filtro de estado esvazia a lista. Item com atualização conta como `atualizar` e `instalado`. Um pack só é `instalado` se todos os itens forem.
R15. Sem "mostrar novos", item com menos estrelas que `limiteEstrelas` fica escondido; pack nunca. "Cabe no meu PC" não filtra quando o contexto não traz `naoCabe`. O filtro de dias tira a entrada sem data de push.
R16. Ordem: tamanho desconhecido vai para o fim; o desempate é por estrelas; a ordem por nome segue o idioma (`pt-BR` ou `en`).
R17. `deParams` corta `q` em 120 caracteres, cada valor em 40 caracteres e cada grupo em 40 valores. Em grupo fixo, aceita só os valores da lista e `?`. Limites: estrelas 10.000.000, contribuidores 100.000, dias 3650.
R18. `valoresDaFaceta` dá os valores fixos na ordem da lista, com `?` no fim se alguma entrada o tem; licença e linguagem vão da mais comum para a menos comum. `filtrosAtivos` não conta busca nem ordem. `faltaDisco` só é verdade com tamanho e espaço livre conhecidos.
R19. `scripts/validar.mjs` recusa no catálogo `usos`, `alvos` e `acesso` fora de `USOS`, `ALVOS` e `ACESSOS`.

## Arquivos

- `packages/core/src/filtros.ts:34` — `FACETAS` e valores fixos
- `packages/core/src/filtros.ts:147` — `atributosDoItem`; `:217` — `atributosDoPack`
- `packages/core/src/filtros.ts:290` — `casa` e `criarPontuador` (`:308`)
- `packages/core/src/filtros.ts:427` e `:437` — `estadoDe` e `falhas`; `:490` — `filtrar`
- `packages/core/src/filtros.ts:554` — `paraParams`; `:571` — `deParams`
- `packages/core/src/filtros.ts:530` — `valoresDaFaceta`
- `packages/core/src/catalog.ts:225` — `matchesSearch`, a busca do terminal e do MCP
- `packages/core/src/filtros-textos.ts` — nomes dos filtros em pt e en
- `scripts/validar.mjs:141` — validação dos campos dos filtros

## Testes

- `packages/core/test/filtros.test.ts` — atributos (`:22`), busca (`:77`), contagens e estado (`:97`), ordem (`:144`), endereço (`:160`), valores (`:183`), nomes (`:205`). Nenhum teste prova a fronteira de 4 e 8 letras da R7.
- `packages/core/test/core.test.ts:68` — busca do terminal com erro de digitação (R10)

## Falhas conhecidas

- O valor `estado: atualizar` nunca casa no site: o contexto dele só devolve `instalado` ou nada (`apps/web/src/features/explorar/Explorar.tsx:52`). O gerenciador informa a atualização (`apps/gerenciador/src/interface/src/features/discover/DiscoverScreen.tsx:122`).
- suspeita: um conector remoto com outra opção entre o transporte e o endereço (`--transport http --scope user nome https://...`) não ganha `chatgpt` (`packages/core/src/filtros.ts:159`).
