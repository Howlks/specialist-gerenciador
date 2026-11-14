# Na web (skills para o Claude.ai)

> Estado: pronto · Área: gerenciador

## O que faz

O Claude.ai não deixa outro app instalar skills na conta da pessoa. Então o gerenciador gera um `.zip` por skill instalada, e a pessoa envia uma vez em Personalizar › Skills. A skill enviada vale no Claude.ai e no Claude Code na web.

## Regras

R1. Serve para skill solta (a pasta com `SKILL.md`) e para plugin (um `.zip` por skill de dentro dele). Outros tipos devolvem `sem-skill`.
R2. Os arquivos vão para `<pasta base>/Para a web/<nome da pasta>.zip`.
R3. O `.zip` leva a pasta inteira, menos `.git`, `node_modules`, `__pycache__`, `.DS_Store`, `.venv`, `venv` e atalhos (links).
R4. Skill com mais de 30 MB devolve `grande` com o nome, e nada é gravado para ela.
R5. Nome de `.zip` que já pertence a outro item ganha o item entre parênteses: `nome (chave).zip`, depois `nome (chave 2).zip`. Gerar de novo o mesmo item reaproveita os nomes dele.
R6. A lista do que foi levado fica em `~/.specialist-agent/web.json`: chave, nome, item, arquivos e data.
R7. "Tirar da lista" apaga os `.zip` do item, menos os que outro item também lista. Falha ao apagar só tira da lista.
R8. Com conta Google, gerar e tirar registram o envio no perfil sincronizado.
R9. A tela tem três partes: como funciona (3 passos), "Já levadas" (gerar de novo, mostrar na pasta, tirar da lista) e "Dá para levar" (gerar).
R10. Depois de gerar, um modal lista os arquivos com o tamanho, os passos de envio e os botões "Mostrar na pasta" e "Abrir o Claude.ai".
R11. A gaveta de um item com skills mostra a mesma ação e a data do último envio.
R12. Gerar não pede a chave da janela.
R13. O gerenciador não remove nada do Claude.ai: a pessoa remove lá e clica em "Tirar da lista".

## Arquivos

- `apps/gerenciador/src/agente/web.ts:15` — pasta, exclusões e limite
- `apps/gerenciador/src/agente/web.ts:57` — gerar os `.zip`
- `apps/gerenciador/src/agente/web.ts:91` — tirar da lista
- `apps/gerenciador/src/agente/zip.ts` — gerador de `.zip` próprio
- `apps/gerenciador/src/agente/rpc.ts:226` — chamadas `webList`, `webExport`, `webForget`
- `apps/gerenciador/src/interface/src/features/web/WebScreen.tsx:116` — a tela
- `apps/gerenciador/src/interface/src/features/web/WebModal.tsx:11` — modal depois de gerar
- `apps/gerenciador/src/interface/src/features/drawer/EntryDetails.tsx:95` — bloco na gaveta

## Testes

- `apps/gerenciador/tests/agente/web.test.ts` — `.zip` com a pasta e o `SKILL.md`, sem `.git`; nomes separados e "tirar" sem apagar o do outro.
- A tela e o modal não têm teste.

## Falhas conhecidas

- É o único caminho para a web e é manual. Não cobre os caminhos sem arquivo: marketplace de plugins no Claude.ai e conector MCP remoto (planejados; veja as specs de instalação pela web).
- Comandos, agentes, hooks e conectores de um plugin não vão no `.zip`.
- O `.zip` é gerado da cópia local, sem conferir segurança nem fixar versão.
- Skills desligadas têm a pasta em `disabled/skills` e geram normalmente; plugin desligado também. Não há aviso disso.
