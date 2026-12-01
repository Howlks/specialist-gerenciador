# Controlador: perfis

> Estado: pronto · Área: núcleo

## O que faz

Um perfil liga só o que uma tarefa usa (vídeo, web, dados, jogos...) e guarda o resto na biblioteca. `specialist-agent perfil <nome>` aplica; `perfil --restaurar` volta ao estado de antes do primeiro perfil. A ferramenta MCP `ativar_perfil` só mostra o que o perfil mudaria.

## Regras

R1. Perfis padrão, fixos no código: `video` (tema `midia`), `web` (`design`), `dados` (sem tema), `jogos`, `dev`, `terminal`, `local`, `reversa`. O tema também entra em `categorias`; `dados` tem a categoria `docs`.
R2. Cada perfil tem `nome`, `descricao`, `palavras[]`, `categorias[]`, `itensCatalogo[]`, `incluir[]`, `excluir[]`.
R3. `itensCatalogo` do padrão são os itens dos packs do tema no catálogo.
R4. A pessoa muda ou cria perfis em `~/.specialist-agent/perfis.json`: `{ versao: 1, fixos: [], perfis: { <id>: {...} } }`. O dela ganha, campo a campo. Id: `^[a-z0-9][a-z0-9-]{0,31}$`.
R5. Um item entra no perfil, nesta ordem: não está em `excluir`; está em `incluir`; é item do catálogo em `itensCatalogo`; tem etiqueta em `categorias`; soma 2 pontos ou mais com as palavras.
R6. Pontos: 2 por palavra no nome ou nas etiquetas; 1 na descrição. As palavras são comparadas pela raiz (até 6 letras).
R7. Plugin entra também quando alguma parte dele (skill, agente, comando) combina.
R8. As etiquetas vêm do catálogo: o item instalado é ligado ao item do catálogo por nome único (id, pasta da skill, `plugin install X@`, `mcp add NOME`). Nome que aponta para dois itens não liga.
R9. Ficam sempre ligados: os `fixos` e os plugins com hooks.
R10. Aplicar: devolve o que combina e está na biblioteca; guarda o que não combina, é gerenciável, está ligado e custa mais que 0.
R11. Antes do primeiro perfil, `antes` registra o que já estava guardado. `perfil --restaurar` volta a esse estado e apaga o perfil ativo.
R12. Guardar ou devolver à mão com perfil ativo atualiza `antes`.
R13. `--ia` não dito: Claude Code, ou a primeira IA presente. `--ia todas` aplica em todas.
R14. `--simular` mostra o plano sem mexer. Um perfil por vez.
R15. `perfil fixar <x>` e `perfil soltar <x>` mudam a lista `fixos`. `perfil` sem nome lista os perfis e o ativo.
R16. O resultado diz a economia em tokens e avisa que conectores MCP, plugins e agentes mudam numa sessão nova.
R17. O nome do perfil não diferencia maiúsculas. Nome desconhecido é erro `Perfil desconhecido: <nome>. Perfis: <ids>` e sai com código 1. Item que falha ao ligar ou guardar também faz `perfil` sair com 1.
R18. `fixar` e `soltar` são palavras reservadas (sem diferenciar maiúsculas): um perfil da pessoa com esse id não se aplica pelo terminal. Sem alvo, é erro de uso.
R19. `perfil fixar|soltar` regrava `perfis.json` com as outras chaves como estavam, `versao: 1` e a nova lista `fixos`.
R20. `perfil --restaurar <nome>` é erro de uso. Sem perfil ativo, avisa e sugere `biblioteca devolver --todos`; sai com 0.
R21. A linha "Ficam (fixos ou com hooks)" lista só os fixos que estavam ligados ou na biblioteca.
R22. `biblioteca guardar --todos` também pula os fixos, os plugins com hooks e o que custa 0.
R23. Itens com o mesmo id na mesma IA ganham o sufixo `#2`, `#3`... `restaurar` e `biblioteca devolver` tiram o sufixo antes de comparar com `antes`; `biblioteca guardar` grava em `antes` com o sufixo.
R24. Depois de aplicar ou restaurar: sobrou algo na biblioteca, o roteador e o registro do conector são criados; biblioteca vazia e sem perfil ativo, o que foi criado sai (veja `controlador-biblioteca.md`, R12).
R25. `ativar_perfil` (MCP) nunca muda o disco. Simula o perfil só na IA do cliente MCP (Claude Code, Cursor ou Codex) e devolve `ligados`, `guardados`, `economia` e o `comando` `specialist-agent perfil <nome>`, que a pessoa roda no terminal. Cliente desconhecido recebe `error` (veja `conector-mcp.md`, R12). Não há restauração pelo MCP: só `perfil --restaurar` no terminal.
R26. O perfil ativo também pesa fora deste comando: `achar_skills` sugere um perfil para a tarefa (`controlador-roteador-e-sugestao.md`, R10) e as recomendações pulam conectores que combinam com o perfil ativo (`controlador-medicao-de-custo.md`, R16).

## Arquivos

- `packages/core/src/controlador/perfis.ts:16` — perfis padrão; `:100` — `mesclarPerfis`; `:137` — `combina`
- `packages/core/src/controlador/catalogo.ts:28` — ligação com o catálogo
- `packages/core/src/node/controlador/controlador.ts:139` — `universo` e o sufixo `#n`; `:205` — `planoPerfil`; `:236` — `executar`; `:284` — `aplicarPerfil`; `:300` — `restaurar`; `:468` — `mudarFixos`
- `packages/cli/src/commands/perfil.ts:36` — comando
- `packages/cli/src/commands/biblioteca.ts:16` — `mostrarMudanca`, a saída do resultado
- `packages/cli/src/mcp/controlador.ts:56` — ferramenta `ativar_perfil`

## Testes

- `packages/core/test/controlador-puro.test.ts` — "perfis", "ligação com o catálogo"
- `packages/core/test/controlador-biblioteca.test.ts` — "perfis: liga, desliga e restaura"
- `packages/cli/test/controlador.test.ts` — "conector MCP: achar, carregar e ativar perfil" (`:85`: `ativar_perfil` devolve o `comando` e a casa falsa fica igual, R25); "terminal: contexto, biblioteca e perfil"

## Falhas conhecidas

- `fixos` são textos crus comparados com o id ou o nome exato. `perfil fixar caveman` não casa com o plugin `caveman@marketplace`, e o comando não avisa (`packages/core/src/node/controlador/controlador.ts:202`, `:468`).
- Suspeita: palavras genéricas (`code`, `test`, `web`, `data`, `model`, `image`, `git`, `token`) com limiar 2 incluem itens demais (`perfis.ts:137`).
- `biblioteca guardar` grava em `antes` o id com `#n` (`packages/core/src/node/controlador/controlador.ts:352`), mas `restaurar` procura o id sem sufixo (`packages/core/src/node/controlador/controlador.ts:311`). Um item duplicado guardado à mão com perfil ativo volta a ser ligado no `--restaurar`.
- `mudarFixos` lê `perfis.json` com a leitura que devolve vazio quando o JSON não pode ser lido, e regrava o arquivo (`packages/core/src/node/controlador/controlador.ts:468-475`). Com o arquivo ilegível, `perfil fixar` ou `soltar` deixa só `versao` e `fixos`: os perfis da pessoa somem, contra R19.
- Biblioteca e perfis não sincronizam entre computadores.
