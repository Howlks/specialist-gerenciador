# Hardware e veredito

> Estado: pronto · Área: núcleo

## O que faz

Detecta a placa de vídeo e a memória do computador e diz se cada item roda bem nele. O veredito aparece no site, no gerenciador, no terminal (`pc`, `instalar`) e no conector MCP (`check_pc`, `get_item`).

## Regras

R1. Windows e Linux: tenta `nvidia-smi` primeiro. Com resposta, a marca é `nvidia` e a VRAM é a maior placa.
R2. Windows sem `nvidia-smi`: `Win32_VideoController` pelo PowerShell. O valor é marcado como aproximado, porque o Windows só informa até 4 GB.
R3. Mac: `system_profiler SPDisplaysDataType -json` (espera 30 s). Em `arm64` sem resposta, assume chip Apple.
R4. Linux sem `nvidia-smi`: `lspci`; sem `lspci`, lê o fabricante em `/sys/bus/pci/devices`. Placa AMD dedicada lê a VRAM em `/sys/class/drm`.
R5. Com várias placas, a principal é NVIDIA, depois Apple, depois a de mais memória.
R6. A RAM vem de `os.totalmem()`, arredondada em GB.
R7. `--gpu`, `--vram` e `--ram` substituem o detectado. `--gpu` aceita `nvidia`, `amd`, `intel`, `apple`, `none` e sinônimos. Número fora de 0 a 1024 é erro de uso.
R8. Vereditos: `ok`, `slow`, `no`, `none` (não sei), `addon` (roda no Claude, qualquer PC).
R9. Item com `req.from` herda o veredito do item apontado.
R10. Item sem versão para o sistema: `no`. Item sem `app` em `env`: `addon`. Item sem `req.v` e sem `req.r`: `ok`.
R11. Sem PC conhecido: `none`. Mac com chip Apple sem RAM informada: `none`.
R12. No Mac, a memória de vídeo usável é 65% da RAM.
R13. Marca errada ou VRAM abaixo do mínimo: `no`, ou `slow`/`ok` se o item roda no processador (`cpu`, `cpuFast`).
R14. VRAM abaixo do ideal ou RAM abaixo do recomendado: `slow`.
R15. `torchFor` devolve `cuda` só com NVIDIA em Windows ou Linux; senão `cpu`.

## Arquivos

- `packages/core/src/hardware.ts:199` — `verdict`
- `packages/core/src/hardware.ts:176` — `applyOverrides`
- `packages/core/src/hardware.ts:230` — `torchFor`
- `packages/core/src/node/hardware.ts:93` — `detectHardware`

## Testes

- `packages/core/test/core.test.ts` — vereditos, detecção por sistema com `run` falso, overrides

## Falhas conhecidas

- Placa AMD ou Intel no Windows com mais de 4 GB sai subestimada; só a nota avisa (`packages/core/src/hardware.ts:106`).
