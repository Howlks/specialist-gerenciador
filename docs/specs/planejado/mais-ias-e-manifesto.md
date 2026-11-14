# Mais IAs e manifesto do projeto

> Estado: planejado · Área: núcleo

## O que faz

Leva o controlador para as IAs que faltam e deixa o setup de um projeto reproduzível: um arquivo no repositório diz quais skills, plugins e conectores aquele projeto usa, e um comando deixa a máquina igual.

## Regras

**Adaptadores**

R1. Cada adaptador novo segue o contrato de `controlador-adaptadores.md`: lê, mede, guarda e devolve só o que é do usuário, e passa pela mesma bateria de testes com casa falsa.
R2. Ordem: VS Code com Copilot (skills e `mcp.json`), OpenCode, o CLI do Google, Windsurf.
R3. IA de conversa sem pasta local (ChatGPT, Claude no navegador) não tem adaptador: é atendida pelo conector hospedado (`instalar-pela-web.md`).
R4. IA que o adaptador não conhece nunca é tratada como outra.

**Formatos**

R5. O controlador lê e escreve os dois formatos de plugin: o do Claude Code e o Agent Plugins. Um item do catálogo declara qual tem; a instalação escolhe o da IA alvo.
R6. `specialist-agent exportar <perfil> --formato <claude|agent-plugins>` gera um plugin com o que o perfil liga.

**Manifesto**

R7. `specialist.json` na raiz do projeto: `{ "versao": 1, "perfil": "<id>", "itens": ["<id>@<commit>"], "orcamento": <tokens> }`.
R8. `specialist-agent sincronizar` mostra o que falta, o que sobra e o que está em outro commit, e abre o plano. Nada muda sem confirmar.
R9. `specialist-agent sincronizar --conferir` não muda nada e sai com erro se a máquina estiver diferente. Serve para CI.
R10. Item do manifesto em risco é recusado, com o motivo.
R11. O manifesto guarda regras junto: `AGENTS.md` é a fonte, e o adaptador gera `CLAUDE.md` e as regras do Cursor a partir dele quando a pessoa pede.

**Medição**

R12. `contexto --comparar <perfil>` mostra o custo antes e depois, por IA, na mesma tabela.
R13. Com chave de API configurada pela pessoa, a medição usa a contagem de tokens do provedor. Sem chave, segue a estimativa e marca com `~`.

## Arquivos

- `packages/core/src/node/controlador/` — um arquivo por adaptador
- `packages/core/src/controlador/` — novo `manifesto.ts`
- `packages/cli/src/commands/` — novos `sincronizar.ts`, `exportar.ts`

## Testes

- A bateria de adaptador, uma vez por IA.
- Manifesto: ida e volta, conferência sem mudança, item em risco recusado.

## Falhas conhecidas

- R5 depende de confirmar a versão final do formato Agent Plugins e quais clientes instalam por ele.
