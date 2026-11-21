# Na web (skills para o Claude.ai)

> Estado: pronto · Área: gerenciador

## O que faz

O Claude.ai não deixa outro app instalar skills na conta da pessoa. Então o gerenciador gera um `.zip` por skill instalada, e a pessoa envia uma vez em Personalizar › Skills. A skill enviada vale no Claude.ai e no Claude Code na web.

## Regras

R1. Serve para skill solta com `SKILL.md` e para plugin (um `.zip` por skill do inventário que tem `SKILL.md`). Chave que não está instalada devolve `sem-item`; outro tipo, ou nenhuma pasta com `SKILL.md`, devolve `sem-skill`.
R2. Os arquivos vão para `<pasta base>/Para a web/<nome da pasta>.zip`.
R3. O `.zip` leva a pasta inteira, menos `.git`, `node_modules`, `__pycache__`, `.DS_Store`, `.venv`, `venv` e atalhos (links).
R4. Se a soma dos arquivos crus de uma skill passa de 30 MiB (31.457.280 bytes; exatamente 30 MiB passa), devolve `grande` com o nome da skill e o item não entra na lista.
R5. Se `nome.zip` já está nos arquivos de outro item do `web.json`, ou já existe na pasta e não é do registro anterior do próprio item (arquivo da pessoa, nunca regravado), sem diferenciar maiúsculas, vira `nome (rótulo).zip`, depois `nome (rótulo 2).zip`. O rótulo é a chave com cada trecho fora de letra, número, `_`, `.` e `-` trocado por `-` (`plugin:a@m` vira `plugin-a-m`). Os `.zip` do registro anterior do próprio item não contam, e o nome é calculado de novo a cada geração. Os `.zip` do registro anterior que a nova geração não usa mais são apagados; só se apaga `.zip` dentro de uma pasta `Para a web`. Todos os `.zip` são montados na memória antes de gravar; se a gravação falha, os `.zip` novos desta geração são apagados e o erro sobe, sem mudar o `web.json`.
R6. A lista do que foi levado fica em `~/.specialist-agent/web.json`: chave, nome, item, arquivos e data.
R7. "Tirar da lista" apaga os `.zip` do item, menos os que outro item também lista. Falha ao apagar só tira da lista.
R8. Com conta Google, gerar e tirar marcam no perfil sincronizado cada skill por `<chave do item>/<nome>`, com o item e `on` ligado ou desligado.
R9. A tela tem três partes: como funciona (3 passos), "Já levadas" (gerar de novo, só se o item ainda está instalado; mostrar na pasta; tirar da lista) e "Dá para levar" (gerar).
R10. Gerar com sucesso fecha a gaveta, recarrega a lista e abre um modal com cada skill pelo nome real do arquivo e o tamanho, os passos 2 e 3 e os botões "Mostrar na pasta" (o primeiro arquivo), "Abrir o Claude.ai" e "Pronto". Falha mostra um aviso: um para `grande`, outro para o resto.
R11. A gaveta de um item com skills mostra a mesma ação e a data do último envio.
R12. Gerar e tirar da lista não pedem a chave da janela.
R13. O gerenciador não remove nada do Claude.ai: a pessoa remove lá e clica em "Tirar da lista".

## Arquivos

- `apps/gerenciador/src/agente/web.ts:15` — pasta, exclusões e limite
- `apps/gerenciador/src/agente/web.ts:57` — gerar os `.zip` e escolher o nome
- `apps/gerenciador/src/agente/web.ts:91` — tirar da lista
- `apps/gerenciador/src/agente/zip.ts` — gerador de `.zip` próprio
- `apps/gerenciador/src/agente/rpc.ts:226` — chamadas `webList`, `webExport`, `webForget`
- `apps/gerenciador/src/agente/account/account.ts:164` — registro do envio no perfil
- `apps/gerenciador/src/interface/src/state/actions.ts:161` — gerar e tirar na tela, avisos
- `apps/gerenciador/src/interface/src/features/web/WebScreen.tsx:116` — a tela
- `apps/gerenciador/src/interface/src/features/web/WebModal.tsx:11` — modal depois de gerar
- `apps/gerenciador/src/interface/src/features/drawer/EntryDetails.tsx:95` — bloco na gaveta

## Testes

- `apps/gerenciador/tests/agente/web.test.ts` — `.zip` com a pasta e o `SKILL.md`, sem `.git`; tipo errado recusado; skill de plugin sem `SKILL.md` pulada; nomes separados para a mesma pasta em três itens, mesmo nome ao gerar de novo, e "tirar" sem apagar o do outro.
- Também cobertos: arquivo da pessoa não regravado, limite no meio do plugin sem `.zip` solto, apagar o `.zip` que o registro não usa mais, falha de gravação sem órfão, caminho fora de `Para a web` não apagado, e a chave do perfil.
- `sem-item` e a tela não têm teste.

## Falhas conhecidas

- É o único caminho para a web e é manual. Não cobre os caminhos sem arquivo: marketplace de plugins no Claude.ai e conector MCP remoto (planejados; veja as specs de instalação pela web).
- Comandos, agentes, hooks e conectores de um plugin não vão no `.zip`.
- O `.zip` é gerado da cópia local, sem conferir segurança nem fixar versão.
- Skills desligadas têm a pasta em `disabled/skills` e geram normalmente; plugin desligado também. Não há aviso disso.
- A tela conta as skills do inventário sem conferir o `SKILL.md`: oferece "Gerar" e mostra contagem que pode estar errada (`apps/gerenciador/src/interface/src/state/derived.ts:90`).
- Trocar a pasta base deixa os `.zip` antigos no caminho velho; a lista segue apontando para lá, e a colisão compara caminhos completos (`apps/gerenciador/src/agente/web.ts:60`, `apps/gerenciador/src/agente/rpc.ts:199`).
- `webForget` apaga `.zip` do disco sem a chave da janela, e o `AGENTS.md` pede confirmação para mudança na máquina (`apps/gerenciador/src/agente/rpc.ts:234`).
- O perfil não migra registros antigos, com chave só pelo nome da skill: ficam com `on` ligado. Nada lê `perfil.web` hoje.
