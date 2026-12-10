# My PC and verdict

> Status: ready · Area: site

## What it does
Detects the user's computer in the browser and says, for each item, whether it runs on that PC.
The verdict rule is the core's (`verdictCode` in `packages/core/src/hardware.ts`); the site turns each code into its own texts in Portuguese and English.
The user can correct the data by hand. Nothing leaves the browser.
Detection is an estimate: a browser that hides the GPU name leaves the PC unknown until the user sets it.
The GPU tables live in `packages/core/src/hardware.ts` (`GPU_TABLES`), shared with the terminal, and need a new row per generation.

## Rules
R1. On each page open, while `pc.src` is empty, it detects on its own: system from the user agent, GPU from WebGL, memory from `deviceMemory`. A detection with no brand writes `src` `''` and tries again on the next open.
R2. `deviceMemory` only counts below 8 GB, because the browser rounds to at most 8.
R3. Video memory is estimated from model tables (NVIDIA desktop and laptop, AMD, Arc).
R4. A desktop NVIDIA model sold with two memory sizes gets the `pc.noteVar` note with both. A laptop with the same model gets no note. The estimated memory is the table's: the RTX 2060 gets 6 and the RTX 3060 gets 12.
R5. On a phone the GPU is not read.
R6. The window lets the user change system, GPU brand, video memory, RAM and free disk.
R7. Changing system, brand, video memory or RAM deletes the note and sets `src` to `manual`. Changing brand or video memory also deletes the detected model and `lap`. Changing the disk only changes the disk.
R8. Brand `none` sets video memory to 0. Brand `apple` clears video memory.
R9. Saved in `pc` in the local state. `src` is `auto` (detection with brand), `manual` (set by hand) or `''` (nothing detected). Reading also accepts `ia`, which nothing writes. The cleanup of what is read is in `site/local-state.md`.
R10. The PC system, when it is `win` or `mac`, also becomes the scripts' system (`os`).
R11. Verdict of an item: `ok`, `slow`, `no`, `none` (needs setting up) or `addon` (Claude add-on).
R12. An item without `req.from` that is not a program is `addon`, unless it has no version for the system.
R13. An item with no version for the system is `no`. On Windows, the note names WSL when the item mentions WSL.
R14. A program with no GPU requirement (`req.v` and `req.r`) is `ok`, even if it asks for RAM.
R15. A PC with no brand or no known video memory gives `none` for a program that needs a GPU.
R16. Apple counts 65% of RAM as video memory. Apple with no RAM informed gives `none`.
R17. Wrong brand or memory below the minimum: `no`, or it runs on the CPU when the item allows it (`slow`, or `ok` with `cpuFast`).
R18. Video memory between the minimum and the recommended, or RAM below what is asked: `slow`.
R19. An item with `req.from` inherits the verdict of the item it points to before any other test: it does not go through its own system test and does not become `addon`. E.g.: `comfyui-mcp` inherits the one from `comfyui`.
R20. Free disk only counts in the "cabe no meu PC" filter, not in the verdict.
R21. Intel with no Arc model gets the `pc.noteIntel` note and `vram` `0`. AMD with no RX model gets `vram` `0`. Apple gets the `pc.noteApple` note and an empty `vram`.
R22. If the scripts' system (`os`) is empty, detection sets it to `mac` when the PC is a Mac, leaves it empty on Linux (there is no Linux script: `site/scripts-and-zip.md` R1) and sets it to `win` in the other cases (phone, unknown).
R23. "Detectar de novo" ("Detect again"): if it finds the brand, it writes the detection with `src` `auto`, keeping the free disk and, when the detection has no RAM, the RAM already set. With no brand, it only warns and does not write.
R24. The top pill shows the model and memory (`RTX 3060 · 12 GB`), the phone text, or the request to set it up. The dot gets the `ok` class with the PC known. Clicking opens the window. Its name is the text on it; with the PC known, screen readers also hear ", meu PC: configurar" (", my PC: set it up") after it.
R25. A program (`env` with `app`) on a phone is `none`, with the `vd.pcT` text.
R26. A pack summary is the worst case among its items (`no`, then `none`, `slow`, `ok`). `addon` counts as `ok`.
R27. A GPU name with an Apple chip number (`M1` to `M9`, the core's `APPLE_CHIP`) and without Intel or Radeon is `apple`. "Apple GPU" alone, which Safari shows on every Mac (Intel ones included), leaves the brand unknown.
R28. The long description (window and cards) joins with ` · `: the GPU model or the long brand name, the video memory (`pc.noVram` when 0; left out on Apple or when unknown), the RAM or `pc.noRam`, and the system. An unknown PC shows `pc.tell`.

## Files
- `apps/web/src/features/my-pc/detection.ts:25` — automatic detection
- `apps/web/src/features/my-pc/gpu.ts:47` — reading the GPU name and notes, with the core's `GPU_TABLES`
- `packages/core/src/hardware.ts:265` — `verdictCode`, the verdict rule (R11 to R19, R25), shared with the terminal
- `apps/web/src/features/my-pc/verdict.ts:27` — `TEXTS`, the site's title and text for each verdict code; `:53` `verdict`; `:60` pack summary
- `apps/web/src/features/my-pc/PCDialog.tsx:20` — change a field by hand; `:39` — `withDetection`, detect again
- `apps/web/src/features/my-pc/usePC.ts:26` — detection on page open
- `apps/web/src/features/my-pc/pc.ts:6` — known PC and short and long descriptions; `:23` — `longPc` (R28)
- `apps/web/src/features/my-pc/PCPill.tsx:8` — top pill

## Tests
- `apps/web/test/logic.test.ts` — GPU name (3060 note), same rules as the core, known cases, pack summary, short description, change by hand
- `apps/web/test/logic.test.ts:113` — every model of the core GPU tables read with the core memory and the two-size note; `M6` is Apple and "Apple GPU" alone is not (R27)
- `apps/web/test/logic.test.ts:133` — every catalog item on 7 PCs (phone, Mac without RAM and unknown PC included): the same verdict and the same Portuguese texts as the core
- `apps/web/test/components.test.tsx:268` — "Detectar de novo" writes the detected GPU and keeps the free disk and the RAM set by hand
- `packages/core/test/core.test.ts:253` — the phone (R25) and the `req.from` chain in the core
- `apps/web/test/logic.test.ts:157` — the short description and part of the long one (R24, R28): only the system name is checked
- No test of detection on page open or of `addon` with `req.from`.

## Known failures
None.
