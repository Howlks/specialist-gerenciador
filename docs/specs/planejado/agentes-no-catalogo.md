# Agentes no catálogo

> Estado: planejado · Área: núcleo, operação, gerenciador e site

## O que faz

O catálogo passa a ter agentes como tipo de item: um arquivo de agente que a IA chama para uma tarefa, como revisar, testar ou desenhar. Ele instala, liga, desliga e remove como os outros tipos e passa pela mesma leitura de segurança.

## Regras

R1. `tipos` ganha a chave `agent` ("Agente" em português, "Agent" em inglês). Item `kind: 'agent'` usa o jeito de instalar novo `agentfile`: `url` https do repositório e `arquivos[]`, caminhos de `.md` dentro dele (`^[A-Za-z0-9._/-]+\.md$`, sem `..`, de 1 a 20 arquivos). Muda `nucleo/catalogo-formato.md` R7 e R12.
R2. Instalar copia cada arquivo para a pasta de agentes do usuário no Claude Code (`~/.claude/agents/`), com o nome do arquivo de origem. Arquivo com o mesmo nome que não veio do Specialist não é trocado: o plano para e diz qual é.
R3. O plano mostra, antes da pergunta, o nome de cada agente e o que o cabeçalho do arquivo pede: `tools` e `model`, quando existem. Cabeçalho que não dá para ler é mostrado como "não lido" e não impede a instalação.
R4. Desligar move o arquivo para `~/.specialist-agent/disabled/agents/`; ligar devolve. Remover apaga só os arquivos que o Specialist pôs, anotados no registro. Tudo com a confirmação de sempre.
R5. O scanner acha agente solto em `~/.claude/agents/*.md` e em `disabled/agents/`, com a chave `agent:<arquivo>`. Liga ao catálogo só com resposta única, pelo `name` do cabeçalho e pelo repositório. Agente de dentro de plugin continua no inventário do plugin (`gerenciador/escanear-instalados.md` R13).
R6. A leitura diária passa a cobrir o tipo `agent`. As regras de instruções já leem `.md` em `agents/` (`operacao/seguranca-do-catalogo.md` R7). Muda R4 de lá.
R7. Agente cujo `tools` pede o terminal sem restrição ganha o achado `ferramenta-ampla`, de nível `info`. Não muda o selo.
R8. Só o Claude Code nesta spec. Em outra IA, o item aparece como os que não servem para ela (`nucleo/alvos-e-dependencias.md`).
R9. Pack pode misturar agentes e outros tipos. O filtro "Tipo" do site e da janela ganha "Agente", e a busca acha pelo nome do agente.
R10. O instalador nunca roda nada do arquivo: copia texto. Nome de arquivo fora do padrão de R1 invalida o item no build e no núcleo.
R11. A curadoria segue `docs/CURADORIA.md`: mesmo limite de estrelas e as mesmas checagens dos outros tipos.

## Arquivos

- `packages/core/src/types.ts:5` — `InstallType` ganha `agentfile`; `:8` — campos novos de `InstallSpec` (R1)
- `packages/core/src/catalog.ts:65` — validação do núcleo; `scripts/validar.mjs:149` — a do build (R1, R10)
- `packages/core/src/plan.ts:126` — passo novo, ao lado de `skilldir` (R2, R3)
- `packages/core/src/node/controlador/claude.ts:38` e `:145` — pasta e inventário de agentes, que o controlador já lê (R4)
- `apps/gerenciador/src/agente/scanner.ts:83` — fonte nova, depois das skills; `apps/gerenciador/src/agente/claude.ts:182` — leitura da pasta (R5)
- `scripts/seguranca.mjs:95` — tipos lidos; `scripts/seguranca-regras.mjs` — `ferramenta-ampla` (R6, R7)
- `data/catalogo.json` — chave `agent` em `tipos` e os primeiros itens (R1, R11)
- `packages/core/src/filtros.ts:217` — tipo novo nos filtros (R9)

## Testes

- `packages/core/test/core.test.ts` — `agentfile` válido; caminho com `..`, sem `.md` ou com 21 arquivos recusado; plano com `tools` e `model`; arquivo de terceiro com o mesmo nome para o plano (R1 a R3, R10).
- `apps/gerenciador/tests/agente/core.test.ts` — scanner acha agente ligado e desligado; ligação por `name` com resposta única; desligar e ligar movem o arquivo; remover não toca em arquivo de terceiro (R4, R5).
- `tests/test-seguranca.mjs` — leitura do tipo `agent`; `ferramenta-ampla` sem mudar o selo (R6, R7).
- `packages/core/test/filtros.test.ts` — filtro e busca por agente (R9). `apps/web/test/dados.test.ts` — item `agent` no build (R1).

## Falhas conhecidas

- Hoje o catálogo tem 7 tipos e nenhum é agente (`nucleo/catalogo-formato.md` R12): agente só entra dentro de plugin.
- O controlador do núcleo já guarda e devolve agentes do usuário (`packages/core/src/node/controlador/claude.ts:145`), mas o scanner da janela não lista agente solto (`apps/gerenciador/src/agente/scanner.ts:21`).
- Sem `planejado/seguranca-fase-2.md`, a cópia vem do HEAD do repositório, e não do commit analisado.
- Fora desta spec: agentes no Cursor e no Codex; agente por projeto (`.claude/agents`); editar o agente pela janela.
