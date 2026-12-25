# My PC

> Status: ready · Area: manager

## What it does

Detects the GPU, the memory, the free disk and the installed tools. With that, the window says what runs well on this computer and warns before installing something that does not run. Detection comes from the core (`packages/core/src/node/hardware.ts`), and so does the verdict (`packages/core/src/hardware.ts`): the window only writes the core's answer in its own language (`apps/manager/src/interface/src/lib/verdict.ts`).

## Rules

R1. Detection runs in a separate thread (`hw-worker`), with the agent's full PATH.
R2. Result: `pc` (system, brand, name, VRAM, RAM, source, whether it is approximate), `prereqs` (each tool: `true`, `false` or `null`) and `freeDisk` in GB.
R3. The free disk is the base folder's, where installs go; a base folder that does not exist yet measures the first folder above it that exists. Changing the base folder in Settings detects again.
R4. A detection error returns a `pc` with source `error` and the message in `note`.
R5. Detects on agent start and sends the result to the window in the `hw` event. The window asks again when opening the screen with no data and on the "Detectar de novo" (Detect again) button, which shows "Detectando o seu computador" (Detecting your computer) until the answer. A request in the middle of a detection waits for the same one, without another thread; with the base folder or the PATH changed in the middle, it detects again when the running one ends. The login shell's PATH arrives after the window can already open: a read made with another base folder or another PATH is not good even for the request without "Detectar de novo" (Detect again), which detects again.
R6. The screen shows: system and agent version, RAM, GPU ("lido por" (read by) and the source), VRAM ("valor aproximado" (approximate) when it is) and "Livre no disco" (Free disk space). With source `error`, it shows "Não deu para ler a placa de vídeo" (could not read the GPU) followed by the `note` message. With no error and no GPU entered (R15), an approximate VRAM or a filled `note` show "Confira a placa e a memória dela" (Check the graphics card and its memory) in place of the core's text, which talks about the terminal flags.
R7. On Apple, VRAM shows as shared: 65% of RAM, rounded down, even with a null `vram` in the detection; with no RAM read, it shows "—". Mac arm64 with no answer from `system_profiler` becomes Apple with source `processador`.
R8. "O que roda no seu PC" (What runs on your PC) counts the catalog items with environment `app` and `req.v` or `req.r` (minimum or recommended VRAM), by the window's verdict: `ok` (Roda bem, Runs well), `slow` (No limite, At the limit), `no` (Não roda, Won't run) and `none` (Sem dados, Unknown). An item with only `req.ram` stays out of the count. An item with `req.from` counts only when it has environment `app` and its own `req.v` or `req.r`; its verdict still follows the base item (R14).
R9. "Ver o que roda bem" (See what runs well) opens Discover with the "Roda no meu PC" (Runs on my PC) filter (`cabe`) on.
R10. Tools show in the core's order: git, uv, node, ffmpeg, espeak, docker, claude. Each one shows "Instalado" (Installed), "Não encontrado" (Not found) or "Não verificado" (Not checked) (icon `check`, `x` or `info`). The "?" opens the explanation and how many catalog items use it. The `claude` row also shows the installed Claude Code version and, when it is older than the manager needs, the out-of-date state with the "Atualizar o Claude" (Update Claude) button (`claude-code-version.md` R10). "Detectar de novo" (Detect again) also reads the Claude Code version again (`claude-code-version.md` R2).
R11. The cloud GPU offer only shows if the feed brings `affiliates.cloud.url`, always with the affiliate link notice. In My PC, when the `no` count is above zero, with the subtitle. In the details of an item with verdict `no`, without the subtitle.
R12. The screen shows the base folder and the button to open it, with the text "Para trocar a pasta, vá em Ajustes" (To change the folder, go to Settings): the folder changes only in Settings (`settings.md` R4), so this row does not repeat the Settings text about changing it. If it does not exist yet (before the first install), the button shows the "não achei para abrir" (Couldn't find it to open) warning, which says the folder is created on the first install. If the call fails (agent down or with an error), the warning is the generic "não consegui fazer isso agora" (Couldn't do that right now), without saying the folder is gone.
R13. In Discover, "não cabe" (does not fit) also considers the disk: an item that needs more space than is free does not fit.
R14. The verdict is the core's `verdictCode` (`core/hardware-and-verdict.md`, R8 to R14 and R23), the same for the window, the site, the terminal and the MCP connector: a Mac with an Apple chip and no RAM gives `none` ("Informe a memória do Mac", Enter your Mac's memory). The window writes its own text for each code of the core, in Portuguese or English. An item with `req.from` gets the base item's verdict, and the drawer says "Depende do <nome>" (Depends on <name>) under it.
R15. "Corrigir a placa de vídeo" (Fix the graphics card): the user picks the brand (or "A detectada" (The detected one)) and the memory in GB and saves it in the `reportedGpu` setting; "Usar a detectada" (Use the detected one) deletes the setting. The agent puts the entered GPU over the detected one with the core's `applyOverrides`, the rule of the terminal's `--gpu` and `--vram`, and the result applies in the `hw` event, in the window's verdict and in the plans. A value the terminal refuses is not saved. The entered GPU and VRAM show as "informado por você" (entered by you). With no `pc` read (R16), the entered GPU has nowhere to go and the screen does not show "informado por você" (entered by you).
R16. A thread that throws or ends without an answer does not leave the PC null: the agent keeps and sends the reason in `error` (`reason`, the message of what the thread threw, or `code`, the code it exited with silently), with the last read that worked (or a null `pc`, no tools and no disk). A call that fails or comes back empty in the window does the same. The screen shows "A detecção não respondeu" (Detection did not answer) with the reason and, when there is a `pc`, "Os dados abaixo são da última leitura que deu certo" (The data below is from the last reading that worked.). The reason text is built in the window, in its language: "a thread terminou sem resposta" (the thread ended without an answer) with the code, or "o agente não mandou o resultado" (the agent did not send the result) with no reason or code. A window call that fails keeps only its code in `call`, never the client's message, which is a raw code (`no-agent`, `internal`): "o agente não respondeu" (the agent did not answer) (`no-agent`), "abra a janela pelo atalho do Specialist Agent" (open the window from the Specialist Agent shortcut) (`no-session`) or "o agente deu erro" (the agent hit an error) (`error`).
R17. In "Corrigir a placa de vídeo" (R15) the empty memory field shows "GB". A memory outside 0 to 1024 marks the field and says "Use um número de 0 a 1024" (Use a number from 0 to 1024) under the row's text, tied to the field, while "Salvar" (Save) stays off. A save the agent took says "Salvei. O que roda no seu PC já usa o que você informou." (Saved. What runs on your PC now uses what you entered.); "Usar a detectada" (Use the detected one) says "Voltei para a placa detectada." (Back to the detected card.). A save that failed says "Não consegui fazer isso agora" (`settings.md` R21), and one without the window key says nothing more than the key's banner.

## Files

- `apps/manager/src/agent/workers/hw-worker.ts:12` — detection, tools and disk (`freeDiskGB` in `packages/core/src/node/hardware.ts:91`)
- `apps/manager/src/agent/rpc.ts:233` — changing the base folder detects again
- `apps/manager/src/agent/controller.ts:334` — `detectHw`; `runWorker` (R16) on line 157; `withGpu` (R15) on line 176
- `apps/manager/src/agent/store.ts:30` — `validGpu`, the check of the `reportedGpu` setting
- `apps/manager/src/interface/src/features/pc/FixGpu.tsx:12` — fixing the GPU, with what each click says (R17); the field in `apps/manager/src/interface/src/components/Field.tsx:43`
- `apps/manager/src/interface/src/state/actions.ts:557` — `refreshHw`; `apps/manager/src/interface/src/state/actions.ts:562` — `seeFits`; `readHw` (R16) on line 98; `:84` — open, with the warning when it did not work
- `apps/manager/src/interface/src/features/pc/PcScreen.tsx:33` — the screen and the count (line 55); "informado por você" (R15) on line 65; the reason text (R16) on line 69
- `apps/manager/src/interface/src/features/pc/CloudOffer.tsx:8` — cloud offer
- `apps/manager/src/interface/src/features/pc/PrereqCell.tsx:7` — each tool
- `apps/manager/src/interface/src/lib/verdict.ts:36` — the core's verdict with the window's text (R14)
- `packages/core/src/hardware.ts:265` — core verdict (`verdictCode`); `parseWinVideo` on line 148
- `apps/manager/src/interface/src/features/discover/DiscoverScreen.tsx:118` — "não cabe" (does not fit) with disk

## Tests

- `apps/manager/tests/interface/discover.test.tsx:72` — the "Livre no disco" (Free disk space) label shows in My PC (only the label, with the demo API, without the worker).
- `packages/core/test/core.test.ts:273` — detection in the core, with fake commands.
- `packages/core/test/filters.test.ts:229` — `notEnoughDisk`, the R13 computation.
- `packages/core/test/free-disk.test.ts` — disk of the requested folder, even when it does not exist (R3).
- `apps/manager/tests/agent/my-pc.test.ts` — detection receives the base folder and runs again when it changes (R3); the entered GPU goes over the detected one and an invalid value does not go in (R15); a thread that throws or exits silently gives `error` with the previous read (R16); requests during detection use the same thread, and a detection requested before the login shell's PATH runs again when it arrives, running or already finished (R5).
- `apps/manager/tests/interface/my-pc.test.tsx` — the failed detection shows the reason, the crashed thread and the failed call show the reason without staying on "Detectando" (Detecting), in Portuguese and English, and the failed call never shows the raw code (R16), without `pc` the entered GPU does not show as "informado por você" (entered by you) (R15), the approximate VRAM asks to check (R6), and fixing the memory saves, shows and goes back to the detected one (R15).
- `apps/manager/tests/interface/base-folder-and-removal.test.ts` — opening a path that does not exist shows the warning; opening that worked or without the key does not; the failed call shows the generic warning (R12).
- `apps/manager/tests/interface/verdict.test.ts` — the window's verdict gives the core's kind for every catalog item on a set of PCs, with a known text for every answer of the core; a Mac with no RAM gives `none`; `req.from` points to the base item (R14).
- `apps/manager/tests/interface/claude-code.test.tsx` — the `claude` row with the version and the out-of-date button (R10).
- `apps/manager/tests/interface/ux-audit-2.test.tsx` — the "GB" hint, the memory out of range with its reason tied to the field and "Salvar" off, the message after saving and after going back to the detected card, the failed save with no "Salvei" (R17); the base folder row points to Settings (R12).
- `apps/manager/tests/agent/ux-audit-styles.test.ts` — the reason in the `--no` tone and the marked field (R17).
- The count, the other tools and the cloud offer have no test.

## Known failures

None.
