# Meu PC e veredito

> Estado: pronto · Área: site

## O que faz
Detecta o computador da pessoa no navegador e diz, para cada item, se ele roda nesse PC.
A pessoa pode corrigir os dados à mão. Nada sai do navegador.

## Regras
R1. Na primeira visita, detecta sozinho: sistema pelo user agent, placa pelo WebGL, memória por `deviceMemory`.
R2. `deviceMemory` só vale abaixo de 8 GB, porque o navegador arredonda para no máximo 8.
R3. A memória de vídeo é estimada por tabelas de modelo (NVIDIA desktop e notebook, AMD, Arc).
R4. Modelo vendido com duas memórias ganha uma nota pedindo conferência.
R5. No celular a placa não é lida.
R6. A janela "Meu PC" deixa mudar sistema, marca da placa, memória de vídeo, RAM e disco livre.
R7. Mudar marca ou memória de vídeo à mão apaga o modelo detectado e a nota. Mudar o disco não mexe na placa.
R8. Marca `none` põe a memória de vídeo em 0. Marca `apple` limpa a memória de vídeo.
R9. Salvo em `pc` no estado local, com `src` igual a `auto` ou `manual`.
R10. O sistema do PC, quando é `win` ou `mac`, também vira o sistema dos scripts (`os`).
R11. Veredito de um item: `ok`, `slow`, `no`, `none` (falta configurar) ou `addon` (complemento do Claude).
R12. Item que não é programa é sempre `addon`, a não ser que não tenha versão para o sistema.
R13. Item sem versão para o sistema é `no`. No Windows, a nota cita o WSL quando o item menciona WSL.
R14. Programa sem requisito de placa é `ok`.
R15. PC sem marca ou sem memória de vídeo conhecida dá `none` em programa que pede placa.
R16. Apple conta 65% da RAM como memória de vídeo. Apple sem RAM informada dá `none`.
R17. Marca errada ou memória abaixo do mínimo: `no`, ou roda pela CPU quando o item permite (`slow`, ou `ok` com `cpuFast`).
R18. Memória de vídeo entre o mínimo e o recomendado, ou RAM abaixo do pedido: `slow`.
R19. Item com `req.from` herda o veredito do item apontado.
R20. O disco livre só entra no filtro "cabe no meu PC", não no veredito.

## Arquivos
- `apps/web/src/features/meu-pc/deteccao.ts:25` — detecção automática
- `apps/web/src/features/meu-pc/gpu.ts:51` — leitura do nome da placa
- `apps/web/src/features/meu-pc/veredito.ts:38` — veredito
- `apps/web/src/features/meu-pc/DialogoPC.tsx:20` — mudar um campo à mão
- `apps/web/src/features/meu-pc/usePC.ts:23` — primeira visita

## Testes
- `apps/web/test/logica.test.ts` — nome da placa, mesmas regras do core, casos conhecidos, mudar à mão

## Falhas conhecidas
- A detecção é uma estimativa: navegador que esconde o nome da placa deixa o PC como "não sei".
- As tabelas de placa são fixas no código e precisam de manutenção a cada geração nova.
