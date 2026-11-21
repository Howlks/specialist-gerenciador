# Meu PC e veredito

> Estado: pronto · Área: site

## O que faz
Detecta o computador da pessoa no navegador e diz, para cada item, se ele roda nesse PC.
A pessoa pode corrigir os dados à mão. Nada sai do navegador.

## Regras
R1. A cada abertura da página, enquanto `pc.src` estiver vazio, detecta sozinho: sistema pelo user agent, placa pelo WebGL, memória por `deviceMemory`. Detecção sem marca grava `src` `''` e tenta de novo na próxima abertura.
R2. `deviceMemory` só vale abaixo de 8 GB, porque o navegador arredonda para no máximo 8.
R3. A memória de vídeo é estimada por tabelas de modelo (NVIDIA desktop e notebook, AMD, Arc).
R4. NVIDIA de desktop de modelo vendido com duas memórias ganha a nota `pc.noteVar` com as duas. Notebook com o mesmo modelo não ganha nota. A memória estimada é a da tabela: a RTX 2060 fica com 6 e a RTX 3060 com 12.
R5. No celular a placa não é lida.
R6. A janela deixa mudar sistema, marca da placa, memória de vídeo, RAM e disco livre.
R7. Mudar sistema, marca, memória de vídeo ou RAM apaga a nota e põe `src` em `manual`. Mudar marca ou memória de vídeo também apaga o modelo detectado e `lap`. Mudar o disco só muda o disco.
R8. Marca `none` põe a memória de vídeo em 0. Marca `apple` limpa a memória de vídeo.
R9. Salvo em `pc` no estado local. `src` é `auto` (detecção com marca), `manual` (ajuste à mão) ou `''` (nada detectado). A leitura aceita também `ia`, que nada grava. A limpeza do que é lido está em `site/estado-local.md`.
R10. O sistema do PC, quando é `win` ou `mac`, também vira o sistema dos scripts (`os`).
R11. Veredito de um item: `ok`, `slow`, `no`, `none` (falta configurar) ou `addon` (complemento do Claude).
R12. Item sem `req.from` que não é programa é `addon`, a não ser que não tenha versão para o sistema.
R13. Item sem versão para o sistema é `no`. No Windows, a nota cita o WSL quando o item menciona WSL.
R14. Programa sem requisito de placa (`req.v` e `req.r`) é `ok`, mesmo que peça RAM.
R15. PC sem marca ou sem memória de vídeo conhecida dá `none` em programa que pede placa.
R16. Apple conta 65% da RAM como memória de vídeo. Apple sem RAM informada dá `none`.
R17. Marca errada ou memória abaixo do mínimo: `no`, ou roda pela CPU quando o item permite (`slow`, ou `ok` com `cpuFast`).
R18. Memória de vídeo entre o mínimo e o recomendado, ou RAM abaixo do pedido: `slow`.
R19. Item com `req.from` herda o veredito do item apontado antes de qualquer outro teste: não passa pelo próprio teste de sistema nem vira `addon`. Ex.: `comfyui-mcp` herda o do `comfyui`.
R20. O disco livre só entra no filtro "cabe no meu PC", não no veredito.
R21. Intel sem modelo Arc ganha a nota `pc.noteIntel` e `vram` `0`. AMD sem modelo RX fica com `vram` `0`. Apple ganha a nota `pc.noteApple` e `vram` vazio.
R22. Se o sistema dos scripts (`os`) está vazio, a detecção o põe em `mac` quando o PC é Mac e em `win` nos outros casos (Linux, celular, desconhecido).
R23. "Detectar de novo": se acha a marca, grava a detecção com `src` `auto` no lugar do PC inteiro, inclusive ajustes à mão e disco. Sem marca, só avisa e não grava.
R24. A pílula do topo mostra o modelo e a memória (`RTX 3060 · 12 GB`), o texto de celular, ou o pedido para configurar. O ponto ganha a classe `ok` com o PC conhecido. Clicar abre a janela.
R25. Programa (`env` com `app`) no celular é `none`, com o texto `vd.pcT`.
R26. O resumo de um pack é o pior caso entre os itens (`no`, depois `none`, `slow`, `ok`). `addon` conta como `ok`.

## Arquivos
- `apps/web/src/features/meu-pc/deteccao.ts:25` — detecção automática
- `apps/web/src/features/meu-pc/gpu.ts:51` — leitura do nome da placa e notas
- `apps/web/src/features/meu-pc/veredito.ts:38` — veredito; `:60` resumo do pack
- `apps/web/src/features/meu-pc/DialogoPC.tsx:20` — mudar um campo à mão; `:58` detectar de novo
- `apps/web/src/features/meu-pc/usePC.ts:23` — detecção ao abrir a página
- `apps/web/src/features/meu-pc/pc.ts:6` — PC conhecido e descrições curta e longa
- `apps/web/src/features/meu-pc/PilulaPC.tsx:8` — pílula do topo

## Testes
- `apps/web/test/logica.test.ts` — nome da placa (nota da 3060), mesmas regras do core, casos conhecidos, resumo do pack, descrição curta, mudar à mão
- Sem teste de "Detectar de novo", da detecção ao abrir a página, de `addon` com `req.from` nem do celular no veredito.

## Falhas conhecidas
- A detecção é uma estimativa: navegador que esconde o nome da placa deixa o PC como "não sei".
- As tabelas de placa são fixas no código e precisam de manutenção a cada geração nova (`apps/web/src/features/meu-pc/gpu.ts:4`).
- "Detectar de novo" apaga o disco livre e os ajustes à mão sem perguntar (`apps/web/src/features/meu-pc/DialogoPC.tsx:61`).
- O veredito está duplicado em `apps/web/src/features/meu-pc/veredito.ts:38` e `packages/core/src/hardware.ts:199`, contra a regra do AGENTS.md de ter a regra de negócio só no core. Só o teste de paridade (`apps/web/test/logica.test.ts:86`) segura as duas iguais, e ele não testa o celular: o core não tem o caso de `veredito.ts:46`.
- Falta spec da descrição longa do PC (`apps/web/src/features/meu-pc/pc.ts:23`).
