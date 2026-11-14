# Controlador: perfis

> Estado: pronto · Área: núcleo

## O que faz

Um perfil liga só o que uma tarefa usa (vídeo, web, dados, jogos...) e guarda o resto na biblioteca. `specialist-agent perfil <nome>` aplica; `perfil --restaurar` volta ao estado de antes do primeiro perfil.

## Regras

R1. Perfis padrão, fixos no código: `video` (tema `midia`), `web` (`design`), `dados` (sem tema), `jogos`, `dev`, `terminal`, `local`, `reversa`.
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

## Arquivos

- `packages/core/src/controlador/perfis.ts:16` — perfis padrão; `:137` — `combina`
- `packages/core/src/controlador/catalogo.ts:28` — ligação com o catálogo
- `packages/core/src/node/controlador/controlador.ts:202` — `planoPerfil`; `:273` — `aplicarPerfil`; `:284` — `restaurar`
- `packages/cli/src/commands/perfil.ts:36` — comando

## Testes

- `packages/core/test/controlador-puro.test.ts` — "perfis", "ligação com o catálogo"
- `packages/core/test/controlador-biblioteca.test.ts` — "perfis: liga, desliga e restaura"

## Falhas conhecidas

- `fixos` são textos crus comparados com o id ou o nome exato. `perfil fixar caveman` não casa com o plugin `caveman@marketplace`, e o comando não avisa (`controlador.ts:199`, `:416`).
- Suspeita: palavras genéricas (`code`, `test`, `web`, `data`, `model`, `image`, `git`, `token`) com limiar 2 incluem itens demais (`perfis.ts:137`).
- Suspeita: `restaurar` tira o sufixo `#n` dos ids, e itens duplicados podem não voltar certo (`controlador.ts:290`).
- Biblioteca e perfis não sincronizam entre computadores.
