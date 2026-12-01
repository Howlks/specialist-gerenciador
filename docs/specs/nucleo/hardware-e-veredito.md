# Hardware e veredito

> Estado: parcial · Área: núcleo

## O que faz

Detecta a placa de vídeo e a memória do computador e diz se cada item roda bem nele. A regra está em `packages/core` e vale no terminal (`pc`, `instalar`, `catalogo <id>`) e no conector MCP (`check_pc`, `get_item`). O site e o gerenciador têm cópias próprias da regra.

## Regras

R1. Windows e Linux: tenta `nvidia-smi` primeiro; no Windows, se falhar, tenta `C:\Program Files\NVIDIA Corporation\NVSMI\nvidia-smi.exe`. Com resposta, a marca é `nvidia`, a VRAM é a da maior placa NVIDIA e as placas de outras marcas não são olhadas.
R2. Windows sem `nvidia-smi`: `Win32_VideoController` pelo PowerShell. Modelo que está na tabela de `parseGPU` sai com a VRAM da tabela. Fora da tabela, usa `AdapterRAM`, e 3,9 GB ou mais vira 4. O valor sai sempre marcado como aproximado (`approx`).
R3. Mac: `system_profiler SPDisplaysDataType -json` (espera 30 s). Em `arm64` sem resposta, assume chip Apple.
R4. Linux sem `nvidia-smi`: `lspci`; sem `lspci`, lê o fabricante em `/sys/bus/pci/devices`. Placa AMD dedicada lê a VRAM em `/sys/class/drm`.
R5. Com várias placas, a principal é NVIDIA, depois Apple, depois a de mais memória.
R6. A RAM vem de `os.totalmem()`, arredondada em GB.
R7. `--gpu`, `--vram` e `--ram` substituem o detectado. `--gpu` aceita `nvidia`, `amd`, `intel`, `apple`, `none` e sinônimos. Número fora de 0 a 1024 é erro de uso.
R8. Vereditos: `ok`, `slow`, `no`, `none` (não sei), `addon` (roda no Claude, qualquer PC).
R9. Item com `req.from` herda o veredito do item apontado; o texto começa por "Depende do", seguido do nome do item.
R10. Item sem versão para o sistema: `no`. Item sem `app` em `env`: `addon`. Item sem `req.v` e sem `req.r`: `ok`.
R11. Sem PC conhecido: `none`. Mac com chip Apple sem RAM informada: `none`.
R12. No Mac, a memória de vídeo usável é 65% da RAM, arredondada para baixo.
R13. Marca errada ou VRAM abaixo do mínimo: `no`, ou `slow`/`ok` se o item roda no processador (`cpu`, `cpuFast`). Sem `req.v`, o mínimo é 1 GB.
R14. VRAM abaixo do ideal ou RAM abaixo do recomendado: `slow`.
R15. `torchFor` devolve `cuda` só com NVIDIA em Windows ou Linux; senão `cpu`.
R16. `--gpu` com marca diferente da detectada apaga o nome e deixa a VRAM em aberto (`null`). `--gpu none` põe VRAM 0.
R17. O site lê o nome da placa pelo WebGL (`WEBGL_debug_renderer_info`, senão `RENDERER`). A RAM vem de `navigator.deviceMemory`, só quando é menor que 8. No celular, não lê a placa.
R18. Site: item com `app` e sistema `mobile` dá `none` antes de qualquer outra regra.
R19. O veredito `no` não bloqueia a instalação: o plano só mostra o aviso "Dá para instalar, mas vai falhar ou ficar muito lento.".
R20. `catalogo <id>` mostra o veredito com o PC detectado. Não aceita `--gpu`, `--vram` nem `--ram`, e julga o sistema real mesmo com `--sistema` de outro.
R21. MCP: `check_pc` conta só itens com `app` e com `req.v` ou `req.r`, e não aceita substituições. O PC é detectado uma vez e fica guardado durante a sessão.

## Arquivos

- `packages/core/src/hardware.ts:199` — `verdict`; `:176` `applyOverrides`; `:230` `torchFor`; `:39` `parseGPU`
- `packages/core/src/node/hardware.ts:115` — `detectHardware`; `:74` `nvidia-smi`
- `packages/core/src/plan.ts:151` — aviso de item que não roda
- `packages/cli/src/commands/catalogo.ts:117` — veredito em `catalogo <id>`
- `packages/cli/src/mcp/tools.ts:212` — `check_pc`; `:175` PC guardado na sessão
- `apps/web/src/features/meu-pc/veredito.ts:38` — cópia do veredito no site
- `apps/web/src/features/meu-pc/deteccao.ts:25` — detecção no navegador
- `apps/gerenciador/src/interface/src/lib/verdict.ts:12` — cópia do veredito no gerenciador

## Testes

- `packages/core/test/core.test.ts` — vereditos, detecção por sistema com `run` falso, overrides (`:274-275` troca de marca e `none`)
- `apps/web/test/logica.test.ts` — `parseGPU` e `detectOS` do site; o veredito do site igual ao do core em 4 perfis (`:87-94`)
- Sem teste para a cópia do gerenciador.

## Falhas conhecidas

- No Windows sem `nvidia-smi`, placa cujo modelo não está na tabela de `parseGPU` sai com no máximo 4 GB; só a nota avisa (`packages/core/src/hardware.ts:119-122`). Vale também para NVIDIA quando falta o `nvidia-smi`.
- O veredito existe em três cópias escritas à mão (core, site e gerenciador), e a regra do repositório pede uma só, em `packages/core`.
- O gerenciador não segue R11: Mac com chip Apple sem RAM dá `v = 0` e sai `no` ou o veredito de processador, nunca `none` (`apps/gerenciador/src/interface/src/lib/verdict.ts:19-22`). Hoje é difícil de alcançar, porque o `hw-worker` preenche a RAM.
- O gerenciador não segue o texto de R9: herda o veredito sem "Depende do" (`apps/gerenciador/src/interface/src/lib/verdict.ts:15`).
- Item sem `req.v` e sem `cpu` mostra "Pede pelo menos undefined GB" (`packages/core/src/hardware.ts:222`). Hoje os itens sem `req.v` têm `cpu`.
