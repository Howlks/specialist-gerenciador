# Meu PC

> Estado: pronto · Área: gerenciador

## O que faz

Detecta a placa de vídeo, a memória, o disco livre e as ferramentas instaladas. Com isso, a janela diz o que roda bem neste computador e avisa antes de instalar algo que não roda. A regra de veredito fica em `packages/core/src/hardware.ts`.

## Regras

R1. A detecção roda numa thread separada (`hw-worker`), com o PATH completo do agente.
R2. Resultado: `pc` (sistema, marca, nome, VRAM, RAM, fonte, se é aproximado), `prereqs` (cada ferramenta: tem, não tem ou não sei) e `discoLivre` em GB.
R3. O disco livre é o da pasta do usuário, não o da pasta base.
R4. Erro na detecção devolve um `pc` com a fonte `erro` e a mensagem.
R5. Detecta ao ligar o agente. A janela pede de novo ao abrir a tela sem dado e no botão "Atualizar".
R6. A tela mostra: sistema e versão do agente, RAM, placa (com a fonte), VRAM (marcada como aproximada quando for) e disco livre.
R7. Em Apple, a VRAM aparece como compartilhada: 65% da RAM.
R8. "O que roda": conta os itens do catálogo com ambiente `app` e requisito de VRAM ou RAM, por veredito: roda, no limite, não roda, não sei.
R9. "Ver o que cabe" abre o Descobrir com o filtro "cabe no meu PC" ligado.
R10. As ferramentas aparecem na ordem do núcleo: git, uv, node, ffmpeg, espeak, docker, claude, com a explicação de cada uma.
R11. A oferta de placa na nuvem aparece quando algo não roda e só se o feed traz `afiliados.nuvem.url`. Sempre com o aviso de link de afiliado.
R12. A tela mostra a pasta base e o botão para abri-la.
R13. No Descobrir, "não cabe" também considera o disco: item que precisa de mais espaço que o livre não cabe.

## Arquivos

- `apps/gerenciador/src/agente/workers/hw-worker.ts:13` — detecção, ferramentas e disco
- `apps/gerenciador/src/agente/controller.ts:137` — `detectHw`
- `apps/gerenciador/src/interface/src/features/pc/PcScreen.tsx:30` — a tela
- `apps/gerenciador/src/interface/src/features/pc/CloudOffer.tsx:8` — oferta de nuvem
- `apps/gerenciador/src/interface/src/features/pc/PrereqCell.tsx` — cada ferramenta
- `apps/gerenciador/src/interface/src/lib/verdict.ts` — veredito na janela
- `apps/gerenciador/src/interface/src/features/discover/DiscoverScreen.tsx:118` — "não cabe" com disco

## Testes

- `apps/gerenciador/tests/interface/descobrir.test.tsx` — o disco livre aparece no Meu PC.
- A detecção em si é testada no núcleo (`packages/core/test/core.test.ts`).
- O resto da tela não tem teste.

## Falhas conhecidas

- O disco medido é o da pasta do usuário. Com a pasta base em outro disco, o número não vale para as instalações. `apps/gerenciador/src/agente/workers/hw-worker.ts:30`
- No Windows sem `nvidia-smi`, a VRAM vem do sistema com teto de 4 GB (limite do núcleo), marcada como aproximada.
- Não há como a pessoa corrigir a placa ou a VRAM na janela; a correção manual só existe no terminal (`--gpu`, `--vram`, `--ram`).
