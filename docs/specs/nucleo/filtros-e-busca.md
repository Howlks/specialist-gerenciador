# Filtros e busca do catálogo

> Estado: pronto · Área: núcleo

## O que faz

Calcula os atributos de cada item e pack, filtra, conta, ordena e lê o filtro do endereço. O Explorar do site, o Descobrir do gerenciador, a busca do terminal e a do conector MCP usam o mesmo módulo.

## Regras

R1. São 15 grupos de filtro (`FACETAS`): `tipo`, `alvo`, `uso`, `cat`, `env`, `so`, `gpu`, `licenca`, `seg`, `midia`, `linguagem`, `tamanho`, `rede`, `acesso`, `estado`.
R2. Valores fixos: `alvo` (`claude-code`, `claude-app`, `cursor`, `codex`, `chatgpt`, `outra`), `uso` (10 valores), `seg` (`ok`, `atencao`, `risco`), `acesso` (`livre`, `claude`, `conta`, `chave`, `pago`), `estado` (`instalado`, `nao`, `atualizar`).
R3. Fora dos grupos: estrelas mínima e máxima, contribuidores, dias desde a última mudança, "cabe no meu PC", "mostrar novos" e "aceita apoio".
R4. São 7 ordens: `relevancia`, `estrelas`, `atualizado`, `tamanho`, `nome`, `contrib`, `novos`.
R5. Os atributos de um item são deduzidos do catálogo (`env`, `kind`, `cats`, `req`, `gh`, `seg`). `usos` e `alvos` acrescentam valores; `acesso`, `offline` e `disco` substituem a dedução.
R6. Conector MCP conta como `cursor` e `codex`; com `--transport http|sse` e endereço https, também `chatgpt`.
R6a. Pack: tipos, usos e licenças somam; sistema e placa são o que todos os itens aceitam; segurança e acesso ficam com o pior item.
R7. A busca ignora acento e caixa. Aceita erro de digitação por distância de edição (`distancia`, limite 2).
R8. `filtrar` devolve os resultados e as contagens por valor de cada grupo.
R9. `paraParams` e `deParams` levam o filtro para o endereço e de volta. `temFiltroNaUrl` diz se o endereço tem filtro.
R10. O terminal e o conector MCP usam só o pontuador (`criarPontuador`), como segunda tentativa depois da busca exata.

## Arquivos

- `packages/core/src/filtros.ts:34` — `FACETAS`
- `packages/core/src/filtros.ts:147` — `atributosDoItem`
- `packages/core/src/filtros.ts:308` — `criarPontuador`
- `packages/core/src/filtros.ts:490` — `filtrar`
- `packages/core/src/filtros.ts:554` — `paraParams`, `deParams`
- `packages/core/src/filtros-textos.ts` — nomes dos filtros em pt e en

## Testes

- `packages/core/test/filtros.test.ts` — atributos, busca, contagens, ordem, endereço, nomes

## Falhas conhecidas

- O valor `estado: atualizar` nunca casa no site, que não sabe o que está instalado (detalhe em `docs/specs/site/`).
