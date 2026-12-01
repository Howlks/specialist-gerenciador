# Controlador: roteador e sugestão por tarefa

> Estado: parcial · Área: núcleo

## O que faz

O roteador é uma skill pequena que fica no contexto e manda a IA pedir ao conector só o que a tarefa precisa. `achar_skills` ranqueia os itens guardados, `carregar_skill` entrega as instruções sob demanda e `ativar_perfil` mostra o que o perfil de uma área ligaria.

## Regras

R1. O roteador se chama `specialist-roteador`. A descrição, em inglês, é a única parte sempre no contexto.
R2. O corpo manda: `achar_skills` com a tarefa; `carregar_skill` com o id; `ativar_perfil` quando a tarefa pede vários itens de uma área, com o aviso de que ele não muda nada e devolve o comando para a pessoa rodar no terminal.
R3. O conector `specialist-agent` é registrado como `npx -y specialist-agent mcp --compacto`: no `~/.claude.json`, no `mcp.json` do Cursor e na tabela `mcp_servers.specialist-agent` do Codex. No Windows (`os: 'win'`), as três IAs recebem `command` `cmd` e `args` `["/c", "npx", "-y", "specialist-agent", "mcp", "--compacto"]`. Não é registrado se a entrada já existe; no Claude Code, nem se o plugin `specialist-agent` está instalado e não desligado em `enabledPlugins`. No Windows, o registro `npx` que já existe só é regravado para `cmd /c npx` se for igual ao que o Specialist Agent criou (`criados` do manifesto), e o manifesto acompanha; qualquer outro fica como está.
R4. Depois de cada mudança, o roteador e o conector são criados se sobra algo guardado daquela IA. São removidos quando a biblioteca dela esvazia e não há perfil ativo, só se o conteúdo continua igual ao criado. A pasta do roteador só sai se ficar vazia.
R5. `achar_skills` procura só no que a IA não está carregando: itens desligados ou na biblioteca, e as partes de plugins nesse estado. Ficam de fora o roteador, o conector, o plugin `specialist-agent` e o tipo `instrucoes`. A opção `todos` do núcleo inclui os ligados; o MCP não a expõe.
R6. O ranking é BM25 local, sem rede e sem modelo. Nome pesa 3, etiquetas 2, descrição 1. Empate é decidido pelo nome. Id repetido no universo ganha o sufixo `#2`, `#3`...
R7. Sinônimos em português e inglês valem metade (26 grupos: vídeo, voz, legenda, dados, site, jogo...).
R8. As palavras são reduzidas à raiz de até 6 letras, sem acento, sem palavras vazias.
R9. `limite` vai de 1 a 10. Pelo MCP, limite ausente, inválido ou 0 vira 5. O resumo de cada item tem até 160 caracteres (157 e `...`).
R10. `achar_skills` devolve também o perfil que mais combina com a tarefa, pelo mesmo ranking. Pelo MCP, cada item traz só `id`, `nome`, `tipo` e `resumo`, o perfil vem só como id e há uma `dica`.
R11. `carregar_skill` devolve o corpo do arquivo sem o cabeçalho. Acima de 60000 caracteres, corta e acrescenta `\n[...]`; abaixo, devolve sem espaços nas pontas. Para skill, devolve a pasta e até 40 arquivos dela: 14 extensões de texto e código, até 4 níveis, sem ocultos e sem o próprio `SKILL.md`.
R12. Para conector MCP ou plugin, `carregar_skill` devolve `ligado` (ligado e fora da biblioteca), `partes` (só se houver) e `comoLigar`. `comoLigar` só existe se o item está na biblioteca; fora dela vem `null`.
R13. Para agente, `carregar_skill` avisa que são instruções de subagente.
R14. `ativar_perfil` simula o perfil na IA que chamou e nunca muda o disco. Devolve `perfil`, `ligados`, quantos guardaria, `economia`, `reiniciar`, `comando` (`specialist-agent perfil <nome>`) e `aviso`. Nome inválido devolve o erro `Perfil desconhecido`.
R15. O roteador não é criado se outro já está visível: no Claude Code, em `~/.claude/skills`; no Codex, nas pastas de skills dele; no Cursor, nas dele e nas do Claude Code e do Codex. No Cursor, com `--projeto`, ele vira a regra `.cursor/rules/specialist-roteador.mdc` do projeto.
R16. `carregar_skill` aceita o id ou, na falta dele, o nome, sem diferença de maiúsculas. Carrega qualquer item da IA, inclusive ligados e `instrucoes`. As partes de plugin têm prioridade. Id desconhecido devolve `Não achei "<id>". Use achar_skills primeiro.`
R17. A IA que chama vem só do `clientInfo.name` do `initialize`: com `claude-code` é o Claude Code, com `cursor` é o Cursor, com `codex` é o Codex. Sem `initialize`, ou com outro nome, o cliente é desconhecido: `achar_skills` devolve `itens: []` e `aviso`, e `carregar_skill` e `ativar_perfil` devolvem `error`, os três com a lista de clientes atendidos (veja `mcp-connector.md`, R12).
R18. Com `--compacto`, as ferramentas têm descrição curta, o esquema vem sem descrições e a resposta sai sem recuo, sem nulos, sem campos vazios e sem `dica`.

## Arquivos

- `packages/core/src/controlador/roteador.ts:4` — nome, descrição, corpo do roteador e argumentos do conector
- `packages/core/src/node/controlador/claude.ts:175`, `codex.ts:70`, `cursor.ts:62` — onde cada IA põe o roteador e o conector; `adaptador.ts:55` — o comando do conector por sistema
- `packages/core/src/node/controlador/controlador.ts:222` — `garantirRoteador`; `:266` — cria ou remove
- `packages/core/src/node/controlador/biblioteca.ts:303` — `atualizarConector`, que troca `npx` por `cmd /c npx`; `:339` — `removerCriados`
- `packages/core/src/controlador/ranking.ts:119` — `buscar` (BM25)
- `packages/core/src/controlador/perfis.ts:151` — `sugerirPerfil`
- `packages/core/src/node/controlador/controlador.ts:401` — `achar`; `:429` — `carregar`
- `packages/cli/src/mcp/controlador.ts:35` — ferramentas MCP; `packages/cli/src/mcp/server.ts:35` — IA do cliente e modo compacto

## Testes

- `packages/core/test/controlador-puro.test.ts` — "ranking local (BM25)"
- `packages/core/test/controlador-adaptadores.test.ts` — roteador e conector por IA, plugin ligado, roteador já visível; `:219` — `cmd /c npx` no Windows nas três IAs (R3)
- `packages/core/test/controlador-biblioteca.test.ts` — roteador e conector entram e saem; "roteador sob demanda: achar e carregar"; `:460` e `:487` — o registro `npx` criado vira `cmd /c npx`, e o da pessoa fica (R3)
- `packages/cli/test/controlador.test.ts` — IA do cliente e cliente desconhecido; "conector MCP: achar, carregar e ativar perfil"; modo compacto

## Falhas conhecidas

- No Codex, a remoção compara só o `command` da tabela (`packages/core/src/node/controlador/biblioteca.ts:373`). Se a pessoa mudou `args` ou `env`, a tabela sai mesmo assim, contra R4. Nenhum teste cobre conteúdo alterado.
- Conector ou plugin desligado fora da biblioteca aparece em `achar_skills`, mas `carregar_skill` devolve `comoLigar: null` (`packages/core/src/node/controlador/controlador.ts:442`), que o modo compacto ainda apaga. A IA fica sem saber como ligar. `ligado` e `partes` não têm teste.
- Para item na biblioteca, `comoLigar` ainda oferece `ativar_perfil` como jeito de ligar (`packages/core/src/node/controlador/controlador.ts:442`), mas a ferramenta só simula (R14).
- `sugerirPerfil` não tem pontuação mínima: qualquer palavra em comum já sugere o melhor perfil (`packages/core/src/controlador/perfis.ts:151`).
- A sugestão só existe pelo conector MCP. No terminal não há comando de sugestão.
- O ranking só olha o que já está instalado ou guardado. Não sugere itens do catálogo para instalar: `search_catalog` é busca por palavras ordenada por estrelas.
- `carregar_skill` entrega instruções de terceiros direto à IA, sem checagem de conteúdo.
