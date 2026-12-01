# Meu PC

> Estado: pronto · Área: gerenciador

## O que faz

Detecta a placa de vídeo, a memória, o disco livre e as ferramentas instaladas. Com isso, a janela diz o que roda bem neste computador e avisa antes de instalar algo que não roda. A detecção vem do núcleo (`packages/core/src/node/hardware.ts`); o veredito na janela é uma cópia própria, em `apps/gerenciador/src/interface/src/lib/verdict.ts`.

## Regras

R1. A detecção roda numa thread separada (`hw-worker`), com o PATH completo do agente.
R2. Resultado: `pc` (sistema, marca, nome, VRAM, RAM, fonte, se é aproximado), `prereqs` (cada ferramenta: `true`, `false` ou `null`) e `discoLivre` em GB.
R3. O disco livre é o da pasta base, onde as instalações vão; pasta base que ainda não existe mede a primeira pasta acima dela que existe. Trocar a pasta base nos Ajustes detecta de novo.
R4. Erro na detecção devolve um `pc` com a fonte `erro` e a mensagem em `note`.
R5. Detecta ao ligar o agente e manda o resultado à janela no evento `hw`. A janela pede de novo ao abrir a tela sem dado e no botão "Detectar de novo", que mostra "Detectando o seu computador" até a resposta. Pedido no meio de uma detecção espera a mesma, sem outra thread; com a pasta base ou o PATH trocados no meio, detecta de novo quando a que está rodando acabar. O PATH do shell de login chega depois que a janela já pode abrir: leitura feita com outra pasta base ou outro PATH não serve nem para o pedido sem "Detectar de novo", que detecta de novo.
R6. A tela mostra: sistema e versão do agente, RAM, placa ("lido por" e a fonte), VRAM ("valor aproximado" quando for) e "Livre no disco". Com a fonte `erro`, mostra "Não deu para ler a placa de vídeo" seguido da mensagem de `note`. Sem erro e sem placa informada (R15), VRAM aproximada ou `note` preenchido mostram "Confira a placa e a memória dela" no lugar do texto do núcleo, que fala das opções do terminal.
R7. Em Apple, a VRAM aparece como compartilhada: 65% da RAM, arredondado para baixo, mesmo com `vram` nulo na detecção. Mac arm64 sem resposta do `system_profiler` vira Apple com a fonte `processador`.
R8. "O que roda no seu PC" conta os itens do catálogo com ambiente `app` e `req.v` ou `req.r` (VRAM mínima ou recomendada), pelo veredito da janela: `ok` (Roda bem), `slow` (No limite), `no` (Não roda) e `none` (Sem dados). Item só com `req.ram` fica fora da conta.
R9. "Ver o que roda bem" abre o Descobrir com o filtro "Roda no meu PC" (`cabe`) ligado.
R10. As ferramentas aparecem na ordem do núcleo: git, uv, node, ffmpeg, espeak, docker, claude. Cada uma mostra "Instalado", "Não encontrado" ou "Não verificado" (ícone `check`, `x` ou `info`). O "?" abre a explicação e quantos itens do catálogo a usam.
R11. A oferta de placa na nuvem aparece só se o feed traz `afiliados.nuvem.url`, sempre com o aviso de link de afiliado. No Meu PC, quando a conta de `no` passa de zero, com o subtítulo. No detalhe de um item com veredito `no`, sem o subtítulo.
R12. A tela mostra a pasta base e o botão para abri-la. Se ela ainda não existe (antes da primeira instalação), o botão mostra o aviso "não achei para abrir", que diz que a pasta é criada na primeira instalação. Se a chamada falha (agente fora ou com erro), o aviso é o genérico "não consegui fazer isso agora", sem dizer que a pasta sumiu.
R13. No Descobrir, "não cabe" também considera o disco: item que precisa de mais espaço que o livre não cabe.
R14. Item com `req.from` recebe o veredito do item base, na janela e no núcleo.
R15. "Corrigir a placa de vídeo": a pessoa escolhe a marca (ou "A detectada") e a memória em GB e salva no ajuste `placa`; "Usar a detectada" apaga o ajuste. O agente põe a placa informada por cima da detectada com `applyOverrides` do núcleo, a regra do `--gpu` e do `--vram` do terminal, e o resultado vale no evento `hw`, no veredito da janela e nos planos. Valor que o terminal recusa não é gravado. A placa e a VRAM informadas aparecem como "informado por você". Sem `pc` lido (R16), a placa informada não tem onde entrar e a tela não mostra "informado por você".
R16. Thread que lança ou termina sem resposta não deixa o PC nulo: o agente guarda e manda o motivo em `erro` (`motivo`, a mensagem do que a thread lançou, ou `codigo`, o código com que ela saiu calada), com a última leitura que deu certo (ou `pc` nulo, sem ferramentas e sem disco). Chamada que falha ou volta vazia na janela faz o mesmo. A tela mostra "A detecção não respondeu" com o motivo e, havendo `pc`, "Os dados abaixo são da última leitura que deu certo". O texto do motivo é montado na janela, no idioma dela: "a thread terminou sem resposta" com o código, ou "o agente não mandou o resultado" sem motivo nem código. Chamada da janela que falha guarda só o código dela em `chamada`, nunca a mensagem do cliente, que é um código cru (`sem-agente`, `interno`): "o agente não respondeu" (`sem-agente`), "abra a janela pelo atalho do Specialist Agent" (`sem-sessao`) ou "o agente deu erro" (`erro`).

## Arquivos

- `apps/gerenciador/src/agente/workers/hw-worker.ts:12` — detecção, ferramentas e disco (`discoLivreGB` em `packages/core/src/node/hardware.ts:91`)
- `apps/gerenciador/src/agente/rpc.ts:224` — trocar a pasta base detecta de novo
- `apps/gerenciador/src/agente/controller.ts:181` — `detectHw`; `runWorker` (R16) na linha 142; `comPlaca` (R15) na linha 159
- `apps/gerenciador/src/agente/store.ts:22` — `placaValida`, a conferência do ajuste `placa`
- `apps/gerenciador/src/interface/src/features/pc/FixGpu.tsx:11` — corrigir a placa
- `apps/gerenciador/src/interface/src/state/actions.ts:266-271` — `refreshHw` e `seeFits`; `lerHw` (R16) na linha 98; `:84` — abrir, com o aviso quando não deu
- `apps/gerenciador/src/interface/src/features/pc/PcScreen.tsx:33` — a tela e a contagem (linha 55); "informado por você" (R15) na linha 65; o texto do motivo (R16) na linha 69
- `apps/gerenciador/src/interface/src/features/pc/CloudOffer.tsx:8` — oferta de nuvem
- `apps/gerenciador/src/interface/src/features/pc/PrereqCell.tsx:7` — cada ferramenta
- `apps/gerenciador/src/interface/src/lib/verdict.ts:12` — veredito na janela
- `packages/core/src/hardware.ts:199` — veredito do núcleo; `parseWinVideo` na linha 107
- `apps/gerenciador/src/interface/src/features/discover/DiscoverScreen.tsx:118` — "não cabe" com disco

## Testes

- `apps/gerenciador/tests/interface/descobrir.test.tsx:55` — o rótulo "Livre no disco" aparece no Meu PC (só o rótulo, com a API de demonstração, sem o worker).
- `packages/core/test/core.test.ts:252` — detecção no núcleo, com comandos falsos.
- `packages/core/test/filtros.test.ts:136` — `faltaDisco`, a conta de R13.
- `packages/core/test/disco-livre.test.ts` — disco da pasta pedida, mesmo sem ela existir (R3).
- `apps/gerenciador/tests/agente/meu-pc.test.ts` — a detecção recebe a pasta base e roda de novo ao trocá-la (R3); a placa informada vai por cima da detectada e valor inválido não entra (R15); thread que lança ou sai calada dá `erro` com a leitura anterior (R16); pedidos durante a detecção usam a mesma thread, e a detecção pedida antes do PATH do shell de login roda de novo quando ele chega, rodando ou já acabada (R5).
- `apps/gerenciador/tests/interface/meu-pc.test.tsx` — a detecção que falhou mostra o motivo, a thread caída e a chamada que falha mostram o motivo sem ficar em "Detectando", em português e em inglês, e a chamada que falha nunca mostra o código cru (R16), sem `pc` a placa informada não aparece como "informado por você" (R15), a VRAM aproximada pede para conferir (R6), e corrigir a memória salva, aparece e volta ao detectado (R15).
- `apps/gerenciador/tests/interface/pasta-base-e-remocao.test.ts` — abrir caminho que não existe mostra o aviso; abrir que deu certo ou sem a chave não mostra; a chamada que falha mostra o aviso genérico (R12).
- O veredito da janela, a contagem, as ferramentas e a oferta de nuvem não têm teste.

## Falhas conhecidas

- No Windows sem `nvidia-smi`, placa fora da tabela do núcleo é detectada com no máximo 4 GB de VRAM (`packages/core/src/hardware.ts:121`); a pessoa corrige pela R15. Placa da tabela pega a VRAM da tabela. As duas saem marcadas como aproximadas (linha 122).
- A janela não usa o veredito do núcleo, e as cópias já diferem: Mac sem RAM dá `none` no núcleo (`packages/core/src/hardware.ts:213`) e, na janela, VRAM 0, que cai em `no` ou no caminho do processador (`apps/gerenciador/src/interface/src/lib/verdict.ts:22`).
- Item com `req.from` só entra na conta do Meu PC se tiver `req.v` ou `req.r` próprio, embora o veredito siga o item base. `apps/gerenciador/src/interface/src/features/pc/PcScreen.tsx:55`
