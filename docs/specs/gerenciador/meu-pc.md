# Meu PC

> Estado: pronto · Área: gerenciador

## O que faz

Detecta a placa de vídeo, a memória, o disco livre e as ferramentas instaladas. Com isso, a janela diz o que roda bem neste computador e avisa antes de instalar algo que não roda. A detecção vem do núcleo (`packages/core/src/node/hardware.ts`); o veredito na janela é uma cópia própria, em `apps/gerenciador/src/interface/src/lib/verdict.ts`.

## Regras

R1. A detecção roda numa thread separada (`hw-worker`), com o PATH completo do agente.
R2. Resultado: `pc` (sistema, marca, nome, VRAM, RAM, fonte, se é aproximado), `prereqs` (cada ferramenta: `true`, `false` ou `null`) e `discoLivre` em GB.
R3. O disco livre é o da pasta do usuário, não o da pasta base.
R4. Erro na detecção devolve um `pc` com a fonte `erro` e a mensagem em `note`.
R5. Detecta ao ligar o agente e manda o resultado à janela no evento `hw`. A janela pede de novo ao abrir a tela sem dado e no botão "Atualizar", que apaga o dado da tela antes de pedir.
R6. A tela mostra: sistema e versão do agente, RAM, placa ("lido por" e a fonte), VRAM ("valor aproximado" quando for) e "Livre no disco".
R7. Em Apple, a VRAM aparece como compartilhada: 65% da RAM, arredondado para baixo, mesmo com `vram` nulo na detecção. Mac arm64 sem resposta do `system_profiler` vira Apple com a fonte `processador`.
R8. "O que roda no seu PC" conta os itens do catálogo com ambiente `app` e `req.v` ou `req.r` (VRAM mínima ou recomendada), pelo veredito da janela: `ok` (Roda bem), `slow` (No limite), `no` (Não roda) e `none` (Sem dados). Item só com `req.ram` fica fora da conta.
R9. "Ver o que roda bem" abre o Descobrir com o filtro "Roda no meu PC" (`cabe`) ligado.
R10. As ferramentas aparecem na ordem do núcleo: git, uv, node, ffmpeg, espeak, docker, claude. Cada uma mostra "Instalado", "Não encontrado" ou "Não verificado" (ícone `check`, `x` ou `info`). O "?" abre a explicação e quantos itens do catálogo a usam.
R11. A oferta de placa na nuvem aparece só se o feed traz `afiliados.nuvem.url`, sempre com o aviso de link de afiliado. No Meu PC, quando a conta de `no` passa de zero, com o subtítulo. No detalhe de um item com veredito `no`, sem o subtítulo.
R12. A tela mostra a pasta base e o botão para abri-la. Se ela ainda não existe (antes da primeira instalação), o botão mostra o aviso "não achei para abrir", que diz que a pasta é criada na primeira instalação. Se a chamada falha (agente fora ou com erro), o aviso é o genérico "não consegui fazer isso agora", sem dizer que a pasta sumiu.
R13. No Descobrir, "não cabe" também considera o disco: item que precisa de mais espaço que o livre não cabe.
R14. Item com `req.from` recebe o veredito do item base, na janela e no núcleo.

## Arquivos

- `apps/gerenciador/src/agente/workers/hw-worker.ts:13` — detecção, ferramentas e disco
- `apps/gerenciador/src/agente/controller.ts:138` — `detectHw`; `runWorker` na linha 123
- `apps/gerenciador/src/interface/src/state/actions.ts:182` — `refreshHw` e `seeFits`; `:62` — abrir, com o aviso quando não deu
- `apps/gerenciador/src/interface/src/features/pc/PcScreen.tsx:30` — a tela e a contagem (linha 51)
- `apps/gerenciador/src/interface/src/features/pc/CloudOffer.tsx:8` — oferta de nuvem
- `apps/gerenciador/src/interface/src/features/pc/PrereqCell.tsx:7` — cada ferramenta
- `apps/gerenciador/src/interface/src/lib/verdict.ts:12` — veredito na janela
- `packages/core/src/hardware.ts:199` — veredito do núcleo; `parseWinVideo` na linha 107
- `apps/gerenciador/src/interface/src/features/discover/DiscoverScreen.tsx:118` — "não cabe" com disco

## Testes

- `apps/gerenciador/tests/interface/descobrir.test.tsx:55` — o rótulo "Livre no disco" aparece no Meu PC (só o rótulo, com a API de demonstração, sem o worker).
- `packages/core/test/core.test.ts:252` — detecção no núcleo, com comandos falsos.
- `packages/core/test/filtros.test.ts:136` — `faltaDisco`, a conta de R13.
- `apps/gerenciador/tests/interface/pasta-base-e-remocao.test.ts` — abrir caminho que não existe mostra o aviso; abrir que deu certo ou sem a chave não mostra; a chamada que falha mostra o aviso genérico (R12).
- O veredito da janela, a contagem, as ferramentas e a oferta de nuvem não têm teste.

## Falhas conhecidas

- O disco medido é o da pasta do usuário. Com a pasta base em outro disco, o número não vale para as instalações. `apps/gerenciador/src/agente/workers/hw-worker.ts:30`
- No Windows sem `nvidia-smi`, placa fora da tabela do núcleo fica com no máximo 4 GB de VRAM (`packages/core/src/hardware.ts:121`). Placa da tabela pega a VRAM da tabela. As duas saem marcadas como aproximadas (linha 122).
- `pc.note` nunca aparece na janela: nem a mensagem de erro da R4 (`hw-worker.ts:17`), nem o aviso "use --vram" (`packages/core/src/hardware.ts:122`). `PcScreen.tsx` não lê `note`.
- Não há como corrigir a placa ou a VRAM na janela; `applyOverrides` só é usado em `packages/cli` (`--gpu`, `--vram`, `--ram`).
- A janela não usa o veredito do núcleo, e as cópias já diferem: Mac sem RAM dá `none` no núcleo (`packages/core/src/hardware.ts:213`) e, na janela, VRAM 0, que cai em `no` ou no caminho do processador (`apps/gerenciador/src/interface/src/lib/verdict.ts:22`).
- Worker que cai (erro ou saída sem mensagem) devolve `hw` nulo (`apps/gerenciador/src/agente/controller.ts:133`). A tela fica no spinner "Detectando o seu computador" sem fim (`PcScreen.tsx:38`); depois de "Atualizar", o dado anterior se perde (`actions.ts:183`).
- `detectHw` não junta pedidos simultâneos: se a janela pede antes de acabar a detecção do início, roda outro worker. `apps/gerenciador/src/agente/controller.ts:139`
- Item com `req.from` só entra na conta do Meu PC se tiver `req.v` ou `req.r` próprio, embora o veredito siga o item base. `apps/gerenciador/src/interface/src/features/pc/PcScreen.tsx:51`
