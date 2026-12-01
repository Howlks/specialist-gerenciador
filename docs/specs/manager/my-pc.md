# My PC

> Status: ready · Area: manager

## What it does

Detects the GPU, the memory, the free disk and the installed tools. With that, the window says what runs well on this computer and warns before installing something that does not run. Detection comes from the core (`packages/core/src/node/hardware.ts`); the verdict in the window is its own copy, in `apps/gerenciador/src/interface/src/lib/verdict.ts`.

## Rules

R1. Detection runs in a separate thread (`hw-worker`), with the agent's full PATH.
R2. Result: `pc` (system, brand, name, VRAM, RAM, source, whether it is approximate), `prereqs` (each tool: `true`, `false` or `null`) and `discoLivre` in GB.
R3. The free disk is the base folder's, where installs go; a base folder that does not exist yet measures the first folder above it that exists. Changing the base folder in Settings detects again.
R4. A detection error returns a `pc` with source `erro` and the message in `note`.
R5. Detects on agent start and sends the result to the window in the `hw` event. The window asks again when opening the screen with no data and on the "Detectar de novo" (Detect again) button, which shows "Detectando o seu computador" (Detecting your computer) until the answer. A request in the middle of a detection waits for the same one, without another thread; with the base folder or the PATH changed in the middle, it detects again when the running one ends. The login shell's PATH arrives after the window can already open: a read made with another base folder or another PATH is not good even for the request without "Detectar de novo" (Detect again), which detects again.
R6. The screen shows: system and agent version, RAM, GPU ("lido por" (read by) and the source), VRAM ("valor aproximado" (approximate) when it is) and "Livre no disco" (Free disk space). With source `erro`, it shows "Não deu para ler a placa de vídeo" (could not read the GPU) followed by the `note` message. With no error and no GPU entered (R15), an approximate VRAM or a filled `note` show "Confira a placa e a memória dela" (Check the graphics card and its memory) in place of the core's text, which talks about the terminal flags.
R7. On Apple, VRAM shows as shared: 65% of RAM, rounded down, even with a null `vram` in the detection. Mac arm64 with no answer from `system_profiler` becomes Apple with source `processador`.
R8. "O que roda no seu PC" (What runs on your PC) counts the catalog items with environment `app` and `req.v` or `req.r` (minimum or recommended VRAM), by the window's verdict: `ok` (Roda bem, Runs well), `slow` (No limite, At the limit), `no` (Não roda, Won't run) and `none` (Sem dados, Unknown). An item with only `req.ram` stays out of the count.
R9. "Ver o que roda bem" (See what runs well) opens Discover with the "Roda no meu PC" (Runs on my PC) filter (`cabe`) on.
R10. Tools show in the core's order: git, uv, node, ffmpeg, espeak, docker, claude. Each one shows "Instalado" (Installed), "Não encontrado" (Not found) or "Não verificado" (Not checked) (icon `check`, `x` or `info`). The "?" opens the explanation and how many catalog items use it.
R11. The cloud GPU offer only shows if the feed brings `afiliados.nuvem.url`, always with the affiliate link notice. In My PC, when the `no` count is above zero, with the subtitle. In the details of an item with verdict `no`, without the subtitle.
R12. The screen shows the base folder and the button to open it. If it does not exist yet (before the first install), the button shows the "não achei para abrir" (Couldn't find it to open) warning, which says the folder is created on the first install. If the call fails (agent down or with an error), the warning is the generic "não consegui fazer isso agora" (Couldn't do that right now), without saying the folder is gone.
R13. In Discover, "não cabe" (does not fit) also considers the disk: an item that needs more space than is free does not fit.
R14. An item with `req.from` gets the base item's verdict, in the window and in the core.
R15. "Corrigir a placa de vídeo" (Fix the graphics card): the user picks the brand (or "A detectada" (The detected one)) and the memory in GB and saves it in the `placa` setting; "Usar a detectada" (Use the detected one) deletes the setting. The agent puts the entered GPU over the detected one with the core's `applyOverrides`, the rule of the terminal's `--gpu` and `--vram`, and the result applies in the `hw` event, in the window's verdict and in the plans. A value the terminal refuses is not saved. The entered GPU and VRAM show as "informado por você" (entered by you). With no `pc` read (R16), the entered GPU has nowhere to go and the screen does not show "informado por você" (entered by you).
R16. A thread that throws or ends without an answer does not leave the PC null: the agent keeps and sends the reason in `erro` (`motivo`, the message of what the thread threw, or `codigo`, the code it exited with silently), with the last read that worked (or a null `pc`, no tools and no disk). A call that fails or comes back empty in the window does the same. The screen shows "A detecção não respondeu" (Detection did not answer) with the reason and, when there is a `pc`, "Os dados abaixo são da última leitura que deu certo" (The data below is from the last reading that worked.). The reason text is built in the window, in its language: "a thread terminou sem resposta" (the thread ended without an answer) with the code, or "o agente não mandou o resultado" (the agent did not send the result) with no reason or code. A window call that fails keeps only its code in `chamada`, never the client's message, which is a raw code (`sem-agente`, `interno`): "o agente não respondeu" (the agent did not answer) (`sem-agente`), "abra a janela pelo atalho do Specialist Agent" (open the window from the Specialist Agent shortcut) (`sem-sessao`) or "o agente deu erro" (the agent hit an error) (`erro`).

## Files

- `apps/gerenciador/src/agente/workers/hw-worker.ts:12` — detection, tools and disk (`discoLivreGB` in `packages/core/src/node/hardware.ts:91`)
- `apps/gerenciador/src/agente/rpc.ts:224` — changing the base folder detects again
- `apps/gerenciador/src/agente/controller.ts:181` — `detectHw`; `runWorker` (R16) on line 142; `comPlaca` (R15) on line 159
- `apps/gerenciador/src/agente/store.ts:22` — `placaValida`, the check of the `placa` setting
- `apps/gerenciador/src/interface/src/features/pc/FixGpu.tsx:11` — fixing the GPU
- `apps/gerenciador/src/interface/src/state/actions.ts:266-271` — `refreshHw` and `seeFits`; `lerHw` (R16) on line 98; `:84` — open, with the warning when it did not work
- `apps/gerenciador/src/interface/src/features/pc/PcScreen.tsx:33` — the screen and the count (line 55); "informado por você" (R15) on line 65; the reason text (R16) on line 69
- `apps/gerenciador/src/interface/src/features/pc/CloudOffer.tsx:8` — cloud offer
- `apps/gerenciador/src/interface/src/features/pc/PrereqCell.tsx:7` — each tool
- `apps/gerenciador/src/interface/src/lib/verdict.ts:12` — verdict in the window
- `packages/core/src/hardware.ts:199` — core verdict; `parseWinVideo` on line 107
- `apps/gerenciador/src/interface/src/features/discover/DiscoverScreen.tsx:118` — "não cabe" (does not fit) with disk

## Tests

- `apps/gerenciador/tests/interface/descobrir.test.tsx:55` — the "Livre no disco" (Free disk space) label shows in My PC (only the label, with the demo API, without the worker).
- `packages/core/test/core.test.ts:252` — detection in the core, with fake commands.
- `packages/core/test/filtros.test.ts:136` — `faltaDisco`, the R13 computation.
- `packages/core/test/disco-livre.test.ts` — disk of the requested folder, even when it does not exist (R3).
- `apps/gerenciador/tests/agente/meu-pc.test.ts` — detection receives the base folder and runs again when it changes (R3); the entered GPU goes over the detected one and an invalid value does not go in (R15); a thread that throws or exits silently gives `erro` with the previous read (R16); requests during detection use the same thread, and a detection requested before the login shell's PATH runs again when it arrives, running or already finished (R5).
- `apps/gerenciador/tests/interface/meu-pc.test.tsx` — the failed detection shows the reason, the crashed thread and the failed call show the reason without staying on "Detectando" (Detecting), in Portuguese and English, and the failed call never shows the raw code (R16), without `pc` the entered GPU does not show as "informado por você" (entered by you) (R15), the approximate VRAM asks to check (R6), and fixing the memory saves, shows and goes back to the detected one (R15).
- `apps/gerenciador/tests/interface/pasta-base-e-remocao.test.ts` — opening a path that does not exist shows the warning; opening that worked or without the key does not; the failed call shows the generic warning (R12).
- The window's verdict, the count, the tools and the cloud offer have no test.

## Known failures

- On Windows without `nvidia-smi`, a GPU outside the core's table is detected with at most 4 GB of VRAM (`packages/core/src/hardware.ts:121`); the user fixes it through R15. A GPU in the table gets the table's VRAM. Both come out marked as approximate (line 122).
- The window does not use the core's verdict, and the copies already differ: a Mac with no RAM gives `none` in the core (`packages/core/src/hardware.ts:213`) and, in the window, VRAM 0, which falls into `no` or into the processor path (`apps/gerenciador/src/interface/src/lib/verdict.ts:22`).
- An item with `req.from` only goes into the My PC count if it has its own `req.v` or `req.r`, although the verdict follows the base item. `apps/gerenciador/src/interface/src/features/pc/PcScreen.tsx:55`
