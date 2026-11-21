# Conselheiro

> Estado: planejado · Área: núcleo e plugin

## O que faz

É o Specialist dentro da IA da pessoa. Olha a tarefa, o projeto e o que está instalado, e diz o que ligar, o que guardar e o que falta instalar, sempre dentro de um orçamento de contexto. Sugere; quem decide é a pessoa. Hoje existe a metade: o roteador e as ferramentas `achar_skills`, `carregar_skill` e `ativar_perfil` (veja `nucleo/controlador-roteador-e-sugestao.md`).

## Regras

**Forma**

R1. No Claude Code é um plugin só, `specialist-agent`: o conector MCP em modo compacto, a skill roteadora, o subagente `specialist` e os comandos `/specialist` e `/specialist perfil`.
R2. Nas outras IAs é o mesmo conector MCP mais a regra ou skill roteadora que o adaptador escreve. Sem hooks: hook custa contexto em toda mensagem.
R3. O plugin inteiro custa menos de 300 tokens sempre ligados. O teste mede.

**Sugerir**

R4. `recomendar(tarefa)` devolve três listas, cada item com o motivo e o custo em tokens:

- **ligar**: instalado e guardado, que serve para a tarefa;
- **guardar**: ligado, que não serve e custa contexto;
- **instalar**: do catálogo, ainda não instalado, com o selo de segurança.

R5. A ordem usa, nesta ordem: encaixe com a tarefa, pack curado do tema, uso da comunidade, estrelas. Item em risco nunca é sugerido.
R6. Sem sinal suficiente, não sugere nada e diz isso. Hoje qualquer palavra em comum sugere um perfil (`packages/core/src/controlador/perfis.ts:151`).
R7. `recomendar` lê o projeto aberto (linguagem, dependências, pastas) para sugerir o perfil sem a pessoa pedir: projeto com Remotion sugere vídeo.
R8. Sugestão de instalar abre o plano no gerenciador. Sem gerenciador, devolve o comando ou o link do site.

**Orçamento de contexto**

R9. A pessoa define um teto de tokens sempre ligados por IA (`perfis.json`, campo `orcamento`). O padrão é 5% da janela do modelo.
R10. `/specialist` mostra o custo de cada item, o total, o teto, e o antes e depois do perfil ativo.
R11. Acima do teto, o conselheiro propõe o que guardar para voltar ao teto, do menos usado para o mais usado (dados da tela Uso).
R12. Onde a IA já adia as ferramentas sozinha (busca de ferramentas do Claude Code), o conselheiro configura isso e conta só o que sobra. Não duplica o recurso.

**Mudar**

R13. Toda mudança passa pela confirmação: janela do gerenciador, ou `confirmado: true` depois de a pessoa dizer sim na conversa. Veja `correcoes-antes-de-abrir.md`, R4.
R14. Toda mudança tem volta: `perfil --restaurar` e a ferramenta `restaurar_contexto`.
R15. O que está fixado (`fixos`) e plugin com hooks nunca são guardados por sugestão.

**Comunidade**

R16. Ranking "o que a comunidade usa por tarefa": só com telemetria anônima e ligada pela pessoa (perfil ativado, itens ligados, sem caminho, sem conteúdo). Até existir, vale o pack curado.
R17. A pessoa exporta o perfil dela como código `SA-` e publica na vitrine da comunidade.

## Arquivos

- `packages/core/src/controlador/` — `ranking.ts`, `perfis.ts`, novo `recomendar.ts`, novo `projeto.ts`
- `packages/cli/src/mcp/controlador.ts` — `recomendar`, `restaurar_contexto`, `ver_contexto`
- `plugins/specialist-agent/` — `agents/specialist.md`, `commands/`, `skills/specialist-roteador/`

## Testes

- `recomendar` com uma casa falsa (`packages/core/test/casa-falsa.ts`): tarefa de vídeo liga o que é de vídeo, guarda o resto, sugere o pack de vídeo.
- Limiar: tarefa sem relação não sugere nada.
- Custo do plugin abaixo de 300 tokens.

## Falhas conhecidas

- O campo `ctx` (0 a 4) existe em 81 itens do catálogo e nada lê. Ou vira o custo estimado na sugestão de instalar, ou sai.
- Biblioteca e perfis do controlador não sincronizam com a conta.
