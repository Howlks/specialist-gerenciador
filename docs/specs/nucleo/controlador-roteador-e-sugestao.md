# Controlador: roteador e sugestão por tarefa

> Estado: parcial · Área: núcleo

## O que faz

O roteador é uma skill pequena que fica no contexto e manda a IA pedir ao conector só o que a tarefa precisa. `achar_skills` ranqueia os itens guardados, `carregar_skill` entrega as instruções sob demanda e `ativar_perfil` liga uma área inteira.

## Regras

R1. O roteador se chama `specialist-roteador`. A descrição, em inglês, é a única parte sempre no contexto.
R2. O corpo manda: `achar_skills` com a tarefa; `carregar_skill` com o id; `ativar_perfil` quando a tarefa pede vários itens de uma área.
R3. O conector é registrado como `npx -y specialist-agent mcp --compacto`.
R4. O roteador é criado quando sobra algo guardado. É removido quando a biblioteca esvazia e não há perfil ativo, só se o conteúdo continua igual ao criado.
R5. `achar_skills` procura só no que a IA não está carregando: itens desligados ou na biblioteca, e as partes de plugins nesse estado.
R6. O ranking é BM25 local, sem rede e sem modelo. Nome pesa 3, etiquetas 2, descrição 1.
R7. Sinônimos em português e inglês valem metade (26 grupos: vídeo, voz, legenda, dados, site, jogo...).
R8. As palavras são reduzidas à raiz de até 6 letras, sem acento, sem palavras vazias.
R9. `limite` vai de 1 a 10. O resumo de cada item tem até 160 caracteres.
R10. `achar_skills` devolve também `perfil`: o perfil que mais combina com a tarefa, pelo mesmo ranking.
R11. `carregar_skill` devolve o corpo do `SKILL.md` sem o cabeçalho, até 60 mil caracteres, a pasta e até 40 arquivos da skill.
R12. Para conector MCP ou plugin, `carregar_skill` devolve se está ligado, as partes e como ligar.
R13. Para agente, `carregar_skill` avisa que são instruções de subagente.
R14. `ativar_perfil` aplica o perfil na IA que chamou e devolve o que ligou, quantos guardou e a economia.

## Arquivos

- `packages/core/src/controlador/roteador.ts:4` — nome, descrição e corpo do roteador
- `packages/core/src/controlador/ranking.ts:119` — `buscar` (BM25)
- `packages/core/src/controlador/perfis.ts:151` — `sugerirPerfil`
- `packages/core/src/node/controlador/controlador.ts:349` — `achar`; `:377` — `carregar`
- `packages/cli/src/mcp/controlador.ts:31` — ferramentas MCP

## Testes

- `packages/core/test/controlador-puro.test.ts` — "ranking local (BM25)"
- `packages/core/test/controlador-biblioteca.test.ts` — "roteador sob demanda: achar e carregar"
- `packages/cli/test/controlador.test.ts` — "conector MCP: achar, carregar e ativar perfil"

## Falhas conhecidas

- `sugerirPerfil` não tem pontuação mínima: qualquer palavra em comum já sugere o melhor perfil (`perfis.ts:151`).
- A sugestão só existe pelo conector MCP. No terminal não há comando de sugestão.
- O ranking só olha o que já está instalado ou guardado. Não sugere itens do catálogo para instalar: `search_catalog` é busca por palavras ordenada por estrelas.
- `carregar_skill` entrega instruções de terceiros direto à IA, sem checagem de conteúdo.
