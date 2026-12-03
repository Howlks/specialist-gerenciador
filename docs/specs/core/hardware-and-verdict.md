# Hardware and verdict

> Status: ready · Area: core

## What it does

Detects the computer's GPU and memory and says whether each item runs well on it. The rule is in `packages/core` and applies in the terminal (`pc`, `instalar`, `catalogo <id>`) and in the MCP connector (`check_pc`, `get_item`). The site uses the same rule through `verdictCode` and turns each code into its own texts. The manager still has its own copy of the rule (see Known failures).

## Rules

R1. Windows and Linux: tries `nvidia-smi` first; on Windows, if it fails, tries `C:\Program Files\NVIDIA Corporation\NVSMI\nvidia-smi.exe`. With a response, the brand is `nvidia`, the VRAM is that of the largest NVIDIA card and cards of other brands are not looked at.
R2. Windows without `nvidia-smi`: `Win32_VideoController` through PowerShell. A model that is in the `parseGPU` table gets the table's VRAM. Outside the table, it uses `AdapterRAM`, and 3.9 GB or more becomes 4. Only then it reads the display adapter keys in the registry (`HardwareInformation.qwMemorySize`, 64 bits, read only): an entry whose `DriverDesc` equals the card name gives its real memory and the 4 GB note goes away; without it, 4 GB and the note stay. The value is always marked as approximate (`approx`).
R3. Mac: `system_profiler SPDisplaysDataType -json` (waits 30 s). On `arm64` without a response, it assumes an Apple chip.
R4. Linux without `nvidia-smi`: `lspci`; without `lspci`, reads the vendor in `/sys/bus/pci/devices`. A dedicated AMD card reads the VRAM in `/sys/class/drm`.
R5. With several cards, the main one is NVIDIA, then Apple, then the one with the most memory.
R6. The RAM comes from `os.totalmem()`, rounded in GB.
R7. `--gpu`, `--vram` and `--ram` replace what was detected. `--gpu` accepts `nvidia`, `amd`, `intel`, `apple`, `none` and synonyms. A number outside 0 to 1024 is a usage error.
R8. Verdicts: `ok`, `slow`, `no`, `none` (don't know), `addon` (runs in Claude, any PC).
R9. An item with `req.from` inherits the verdict of the item it points to; the text starts with "Depende do" ("Depends on"), followed by the item's name.
R10. An item without a version for the system: `no`. An item without `app` in `env`: `addon`. An item without `req.v` and without `req.r`: `ok`.
R11. No known PC: `none`. A Mac with an Apple chip and no RAM given: `none`.
R12. On Mac, the usable video memory is 65% of the RAM, rounded down.
R13. Wrong brand or VRAM below the minimum: `no`, or `slow`/`ok` if the item runs on the processor (`cpu`, `cpuFast`). Without `req.v`, the minimum is 1 GB, also in the text ("Pede pelo menos 1 GB").
R14. VRAM below the ideal or RAM below the recommended: `slow`.
R15. `torchFor` returns `cuda` only with NVIDIA on Windows or Linux; otherwise `cpu`.
R16. `--gpu` with a brand different from the detected one clears the name and leaves the VRAM open (`null`). `--gpu none` sets VRAM to 0.
R17. The site reads the GPU name through WebGL (`WEBGL_debug_renderer_info`, otherwise `RENDERER`). The RAM comes from `navigator.deviceMemory`, only when it is less than 8. On a phone, it does not read the GPU.
R18. A phone (system `mobile`, which only the site passes): an item with `app` gives `none` (code `mobile`) before any other rule except `req.from`. The type of the PC the verdict reads (`VerdictPC`) accepts `mobile`; `parseOS` and `currentOS` do not.
R19. The `no` verdict does not block the install: the plan only shows the warning "Dá para instalar, mas vai falhar ou ficar muito lento." ("You can install them, but they will fail or be very slow.").
R20. `catalogo <id>` shows the verdict with the detected PC. It does not accept `--gpu`, `--vram` or `--ram`, and judges the real system even with `--sistema` set to another one.
R21. MCP: `check_pc` counts only items with `app` and with `req.v` or `req.r`, and does not accept overrides. The PC is detected once and kept for the session.
R22. The GPU memory tables (`GPU_TABLES`: NVIDIA desktop and laptop, the two sizes of a desktop model, AMD RX and Intel Arc) and the Apple chip pattern (`APPLE_CHIP`, `M1` to `M9`) are exported for the site, which reads the browser's GPU name with them: a new generation needs a row only here. A desktop model sold with two sizes gets the note "Existe versão de 8 ou 12 GB. Confira."; a laptop model gets none.
R23. `verdictCode(item, pc, lookup)` is the only verdict rule: it returns the verdict (`k`), the reason (`code`: `mobile`, `os`, `osWsl`, `addon`, `any`, `cfg`, `macRam`, `cpuFast`, `cpu`, `brand`, `min`, `minMac`, `lim`, `ram` or `ok`), the numbers for the text (`params`) and the items inherited through `req.from`, the nearest first. `verdict` is its Portuguese wrapper for the terminal and the MCP connector, with the same texts as before; the site maps each code to its `vd.*` keys.

## Files

- `packages/core/src/hardware.ts:265` — `verdictCode`; `:313` `verdict`; `:214` `applyOverrides`; `:320` `torchFor`; `:52` `parseGPU`
- `packages/core/src/node/hardware.ts:119` — `detectHardware`; `:74` `nvidia-smi`; `:40` — the registry query
- `packages/core/src/hardware.ts:137` — `parseWinRegistryVram`; `:148` — `parseWinVideo`
- `packages/core/src/plan.ts:170` — warning for an item that does not run
- `packages/cli/src/commands/catalog.ts:117` — verdict in `catalogo <id>`
- `packages/cli/src/mcp/tools.ts:259` — `check_pc`; `:224` PC kept in the session
- `apps/web/src/features/my-pc/verdict.ts:27` — the site's texts for each verdict code
- `apps/web/src/features/my-pc/detection.ts:25` — detection in the browser
- `apps/gerenciador/src/interface/src/lib/verdict.ts:12` — copy of the verdict in the manager

## Tests

- `packages/core/test/core.test.ts` — verdicts (the 1 GB minimum without `req.v`), detection per system with a fake `run` (the registry memory of a Windows card outside the table, and 4 GB with the note without it), overrides (`:311-312` `none` and brand change)
- `packages/core/test/core.test.ts:250` — verdict codes: the phone, the reason of a missing version, the minimum in the params and the `req.from` chain (R18, R23)
- `apps/web/test/logic.test.ts` — the site's `parseGPU` and `detectOS`
- `apps/web/test/logic.test.ts:106` — every model of `GPU_TABLES` read by the site with the core's memory, and the two-size note (R22)
- `apps/web/test/logic.test.ts:126` — the site's verdict and Portuguese texts equal to the core's for every item on 7 PCs, the phone included
- No test for the manager's copy.

## Known failures

- Waits on the manager task: the manager still has its own copy of the verdict (`apps/gerenciador/src/interface/src/lib/verdict.ts:12`). It should map `verdictCode` to its `v.*` keys, as the site does with `vd.*`; that also ends the two bullets below.
- Waits on the manager task: the manager does not follow R11: a Mac with an Apple chip and no RAM gives `v = 0` and comes out `no` or the processor verdict, never `none` (`apps/gerenciador/src/interface/src/lib/verdict.ts:19-22`). Today this is hard to reach, because the `hw-worker` fills in the RAM.
- Waits on the manager task: the manager does not follow the text of R9: it inherits the verdict without "Depende do" ("Depends on") (`apps/gerenciador/src/interface/src/lib/verdict.ts:15`).
