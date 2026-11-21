# Tela de perfis e de contexto

> Estado: planejado · Área: gerenciador

## O que faz

Uma tela nova na janela, "Perfis", mostra quanto cada IA (Claude Code, Cursor e Codex) carrega em toda conversa, deixa montar e editar perfis (que itens ficam ligados, quais ficam guardados) e aplicar um perfil ou voltar ao estado de antes, sempre depois de a pessoa confirmar na janela. É trocar de "vídeo" para "web" sem abrir o terminal. Constrói depois de `correcoes-antes-de-abrir.md`, de `conselheiro.md` (R9 a R11), de `perfil-por-ferramenta.md` e de `guias-e-dicas.md` (R14 a R16). Hoje o gerenciador não usa o controlador de contexto do núcleo.

## Regras

**Ver o custo**
R1. `View` ganha `perfis`, entre Packs e Uso na barra lateral. A tela tem uma aba por IA presente (`presentes()`, na ordem de `IAS`). Sem nenhuma, mostra só o vazio.
R2. `contexto()` (chamada nova, sem a chave) devolve, por IA presente, o `Resumo` do núcleo (itens, `total`, `biblioteca`, `perfil`), as `recomendacoes`, o `teto` (`conselheiro.md` R9) e, com `total` acima dele, a `proposta` (R11 de lá). O controlador usa o `home` e o `env` do agente, `projeto: null` e o catálogo carregado. Só lê: a foto dos arquivos fica igual. Cada item sai só com `id`, `nome`, `tipo`, `tokens`, `custo`, `estimado`, `ligado`, `naBiblioteca`, `gerenciavel`, `motivo`, `catalogo` e `tags`: nunca `caminho`, `alavanca`, `instrucoes`, nem a `descricao` de conector (pode ter segredo no argumento).
R3. A aba mostra o total sempre ligado, a biblioteca (itens e tokens), o perfil ativo, a barra total/teto e a tabela de itens na ordem de `contexto` (tokens, custo, id), com o estado da CLI (ligado, desligado, biblioteca, sempre, fixo, outra IA). Custo 0 só aparece em "Mostrar tudo", menos os da biblioteca (`nucleo/controlador-medicao-de-custo.md` R15). Estimativa leva `~` (R10 de lá); item do catálogo ainda não instalado traz os tokens estimados do catálogo, com `~`, e sem o campo mostra `—`.
R4. Recomendações (até 8) e `proposta` aparecem como texto, com o comando de guardar e o de voltar. Não há botão que guarde item solto (veja "Falhas conhecidas").
R5. O teto é um campo por aba. `tetoSalvar(ia, valor)` (com a chave) grava `orcamento.<ia>` em `perfis.json` com inteiro maior que 0; vazio tira a chave; outro valor é recusado. As outras chaves do arquivo ficam como estavam.

**Montar e editar**
R6. A lista traz, por perfil: id, nome, descrição, origem (`padrão`, `padrão alterado`, `seu`), quantos itens ficam ligados e a `economia` na IA da aba (`planoPerfil`, sem gravar) e a marca "ativo" nas IAs onde está. `perfis()` (sem a chave) devolve isso, com `fixos` e o estado por IA.
R7. Criar: id de `^[a-z0-9][a-z0-9-]{0,31}$`, sugerido do nome, único, e fora das palavras reservadas `fixar`, `soltar`, `exportar` e `importar`. Nome de 1 a 40 letras, descrição de 1 a 280, até 60 palavras e 20 categorias de 1 a 24 caracteres sem espaço. Fora disso o botão Salvar fica desligado e `perfilSalvar` recusa.
R8. Para cada item gerenciável da IA da aba o editor mostra o que o perfil faz com ele (liga ou guarda, pela mesma `combina`) e três escolhas: "pelo perfil", "sempre ligado" (`nome` em `incluir`) e "sempre guardado" (`nome` em `excluir`). Escolher tira o nome da outra lista. Item fixo ou plugin com hooks mostra "sempre ligado" e não tem escolha (`nucleo/controlador-perfis.md` R9).
R9. A prévia vem de `perfilPlano(rascunho, ia)` (sem a chave, sem gravar): `ligar`, `guardar`, `fixos`, `economia`, `reiniciar` e o total que sobra. Passando do teto, a tela avisa.
R10. `perfilSalvar(perfil)` (com a chave) grava `perfis.<id>` em `perfis.json`: todos os campos de um perfil seu; de um padrão, só os que diferem dele (`nucleo/controlador-perfis.md` R4). Mantém `fixos`, `orcamento`, `ferramentas` e qualquer outra chave, e `versao: 1`.
R11. `perfilApagar(id)` (com a chave, depois de um modal): tira a entrada. Perfil seu some; padrão alterado volta ao padrão; padrão sem alteração é recusado. Perfil ativo em alguma IA é recusado com `ativo`.
R12. `perfilFixar(nomes, on)` (com a chave) faz o `fixar` e o `soltar` do núcleo, gravando o `nome` do item (o que `ehFixo` compara). A lista de itens tem a escolha "sempre ligado (fixo)".
R13. Conector medido (`mcp-medidas.json`) mostra a lista de ferramentas com tokens e uma caixa; desmarcar grava `ferramentas.<conector>` do perfil (`perfil-por-ferramenta.md` R1). Não medido mostra "não medido" e `contexto --medir`: a janela nunca liga um conector para medir.
R14. Com `perfis.json` presente e ilegível (não lê como objeto), `perfilSalvar`, `perfilApagar`, `perfilFixar` e `tetoSalvar` recusam com o caminho no erro e o arquivo fica igual, byte a byte.

**Aplicar e voltar**
R15. "Aplicar" abre um modal com a IA, as cinco partes de `perfil <id> --explicar` (`guias-e-dicas.md` R15 e R16, da mesma função do núcleo), `economia` e o aviso de `reiniciar`. "Confirmar" só liga depois de o plano carregar; cancelar não muda nada. O modal mostra `nome` e `descricao` como texto.
R16. `perfilAplicar(id, ia, plano)` (com a chave; `plano` é `{ ligar, guardar }` com os ids que o modal mostrou) cria uma tarefa `profile` na fila, com um passo `fn`, e devolve o `Job`. O passo recalcula `planoPerfil`: se `ligar` ou `guardar` diferem do confirmado (como conjuntos), termina em erro `plano mudou` e nada muda. Senão chama `aplicarPerfil`, escreve no log o que ligou, o que guardou e a economia, e a tarefa fica `error` se algum item falhou. A fila roda uma tarefa por vez.
R17. "Voltar ao estado de antes" só vale com perfil ativo na IA. O modal mostra `restaurar(ia, { simular: true })`. `perfilRestaurar(ia, plano)` segue R16 com a tarefa `restore` e chama `restaurar`. Sem perfil ativo devolve `null`, sem tarefa.
R18. Depois da tarefa o agente faz o `rescan` e a tela relê `contexto()` e `perfis()`.
R19. Sem a chave, `perfilSalvar`, `perfilApagar`, `perfilFixar`, `tetoSalvar`, `perfilAplicar` e `perfilRestaurar` respondem 403 `confirmar` e nada muda. Só os dois últimos guardam pedido pendente (origem `link`, ação `profile` ou `restore`, com `ia`). A janela trata o 403 como em `correcoes-antes-de-abrir.md` R8. Muda `gerenciador/confirmacao-na-janela.md` R1, R3 e R12.

**Pedidos de fora**
R20. `POST /api/pedido` aceita também `{ perfil: { id, ia } }` e `{ restaurar: { ia } }`, com `abrir` (padrão falso). Id fora do formato, perfil desconhecido, `ia` fora de `IAS` (hoje `claude`, `cursor` e `codex`) ou ausente do computador, e `restaurar` sem perfil ativo dão 400 `perfil` ou `restaurar`. Resposta `{ ok: true, janela }`, com `janela` verdadeiro se há janela conectada. O pedido leva só id e IA: o plano vem do núcleo.
R21. Com janela conectada, o pedido vira pedido pendente (origem `app`) e o evento `request`: a janela vai para Perfis e abre o modal de R15 ou R17. Sem janela e com `abrir`, o agente abre uma e o pedido espera nela, como o `open_in_app`. Sem janela e sem `abrir`, nada fica guardado. O pedido nunca muda o disco.
R22. Terminal: `perfil <nome>` e `perfil --restaurar` imprimem o plano. Com o agente rodando e janela conectada, mandam o pedido (sem `abrir`), dizem "Confirme na janela" e saem com 0. Sem agente, sem janela ou com `--ia todas`, perguntam `[s/N]` (a pergunta é de `planejado/conselheiro.md` R19): outra resposta sai com 0 e o disco fica igual, e sem terminal interativo sai com 1; sim aplica no próprio processo. `--simular` não pergunta nem manda pedido. Não existe `--sim`. Muda `nucleo/controlador-perfis.md` R14 e R25.
R23. MCP: `ativar_perfil` e `restaurar_contexto` não mudam o disco. Com o agente instalado mandam o pedido com `abrir` e devolvem o plano (`ligados`, `guardados`, `economia`), o `comando` do terminal e `pedido: 'na-janela'`; sem agente devolvem só o plano e o `comando` (`conselheiro.md` R13 e `correcoes-antes-de-abrir.md` R4, que valem até aqui). Muda `nucleo/conector-mcp.md` R9.
R24. Os textos novos saem em português e em inglês. O modo demonstração tem a tela com dados de exemplo e as mesmas confirmações, sem agente.

## Arquivos

- `apps/gerenciador/src/agente/perfis.ts` (novo) — cria o controlador do núcleo e implementa `contexto`, `perfis`, `perfilPlano`, `perfilSalvar`, `perfilApagar`, `perfilFixar`, `tetoSalvar` e os passos das tarefas
- `apps/gerenciador/src/agente/rpc.ts:93` — `naJanela` e as chamadas novas; `apps/gerenciador/src/agente/controller.ts:159` — `handleRequest` para `profile` e `restore`
- `apps/gerenciador/src/agente/servidor.ts:315` — `/api/pedido` com `perfil`, `restaurar`, `abrir` e `janela`; `apps/gerenciador/src/agente/inicio.ts:144` — `aoPedido`
- `apps/gerenciador/src/shared/api.ts:25` — `SaCalls`; `apps/gerenciador/src/shared/types.ts:144` — `JobKind`; `:253` — `RequestAction` e `PlanRequest` com `ia`
- `apps/gerenciador/src/interface/src/features/perfis/` (novo) — `PerfisScreen`, abas, editor, `PerfilModal`; `apps/gerenciador/src/interface/src/features/shell/views.ts:12` e `apps/gerenciador/src/interface/src/features/shell/Sidebar.tsx:11` — a tela e o item do menu; `apps/gerenciador/src/interface/src/state/store.ts:25` — `View` e `Modal`; `apps/gerenciador/src/interface/src/state/request-actions.ts:30` — `openRequest`
- `apps/gerenciador/src/interface/src/api/demo/index.ts:126` — chamadas de demonstração; `apps/gerenciador/src/interface/src/i18n/pt/base.ts` e `apps/gerenciador/src/interface/src/i18n/en/base.ts` — textos
- `packages/core/src/node/controlador/controlador.ts:416` — `mudarFixos` e novas gravações de `perfis.json` (R5, R10, R14); `:202` — `planoPerfil` aceita rascunho
- `packages/cli/src/commands/perfil.ts:63` — pergunta e pedido (R22); `packages/cli/src/agente/abrir.ts:73` e `packages/cli/src/agente/processo.ts:48` — `pedirAoAgente` devolve o corpo; `packages/cli/src/mcp/controlador.ts:48` — R23

## Testes

- **Leitura e gravação (R1 a R14):** `apps/gerenciador/tests/agente/perfis.test.ts` (novo) — casa falsa (`packages/core/test/casa-falsa.ts`): `contexto` sem os campos de R2 e com a foto igual; `perfilPlano` não grava; `perfilSalvar` guarda só o que difere do padrão e mantém as outras chaves; apagar nos três casos e com perfil ativo; `perfis.json` quebrado fica igual; fixar e teto.
- **Aplicar e pedidos (R15 a R21):** o mesmo arquivo, com a fila real: `perfilAplicar` roda `aplicarPerfil`; item que mudou entre o modal e o passo dá `plano mudou` e a casa fica igual; `perfilRestaurar` volta ao `antes`, sem perfil dá `null`. `apps/gerenciador/tests/agente/confirmacao.test.ts` (muda) — sem a chave, 403 e disco igual nas seis chamadas; pedidos de `/api/pedido` com e sem janela, com e sem `abrir`, e os 400.
- **Tela (R1 a R4, R6 a R9, R15, R17, R19, R24):** `apps/gerenciador/tests/interface/perfis.test.tsx` (novo) — abas, `~` e `—`, escolha de item e prévia, modal de aplicar e de voltar, 403 sem "Na fila", pedido de fora abre o modal, demonstração.
- **Terminal e MCP (R22, R23):** `packages/cli/test/perfil-janela.test.ts` (novo) — agente falso: com janela, só o pedido; sem, `[s/N]` e `fotografar` igual no "não"; `--simular`; `--sim` recusado. `packages/cli/test/controlador.test.ts` (muda) — `ativar_perfil` e `restaurar_contexto` não mudam a casa e trazem `pedido` ou `comando`.

## Falhas conhecidas

- O gerenciador não usa o controlador: Instalados não mostra o que a biblioteca guardou, e a skill guardada por um perfil some de lá (`apps/gerenciador/src/agente/controller.ts:96`; veja `planejado/gerenciador-em-todas-as-ias.md`).
- As duas contas de tokens de skill divergem: `apps/gerenciador/src/agente/scanner.ts:95` e `packages/core/src/controlador/tokens.ts:15`. A tela Perfis usa a do núcleo; Instalados, a outra.
- `perfil` aplica sem perguntar (`packages/cli/src/commands/perfil.ts:63`) e o `--sim` é recusado por `checkFlags` (`packages/cli/src/args.ts:126`).
- `mudarFixos` lê `perfis.json` ilegível como `{}` e regrava o arquivo só com `fixos` (`packages/core/src/node/controlador/controlador.ts:420`); `configPerfis` descarta `orcamento` e `ferramentas` (`:98-101`).
- `/api/pedido` só aceita ids do catálogo e `chamarAgente` só devolve `r.ok` (`apps/gerenciador/src/agente/servidor.ts:315`, `packages/cli/src/agente/processo.ts:55`).
- O catálogo não tem custo em tokens do item não instalado (`planejado/conselheiro.md`, "Falhas conhecidas"); até entrar, a coluna mostra `—`.
- suspeita: terminal e agente gravam `manifesto.json` sem trava, e dois `perfil` ao mesmo tempo podem perder o `antes` (`packages/core/src/node/controlador/biblioteca.ts:81`).
- Fora desta spec: guardar, devolver, ligar e remover item solto pela tela; medir conector pela janela (roda processo); exportar e importar perfil pela tela (`planejado/perfis-compartilhados.md`, sem spec dona ainda); confirmar `copia enviar` e `trazer` na janela e perfil ativo na cópia (`planejado/backup-em-git.md`; sem spec dona ainda, entrariam como tipo novo de pedido de R20); custo do projeto aberto e o limite do `specialist.json` (a janela não tem projeto); `--ia todas` pela janela; IAs além das três.
