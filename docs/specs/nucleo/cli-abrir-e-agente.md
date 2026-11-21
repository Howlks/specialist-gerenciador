# CLI: abrir e agente

> Estado: pronto · Área: núcleo

## O que faz

`abrir` instala o agente local na pasta do usuário (na primeira vez), liga e abre o gerenciador. `agente` liga, desliga, mostra o estado, configura atalhos e remove. O servidor do agente está em `apps/gerenciador` (veja `docs/specs/gerenciador/`).

## Regras

R1. Tudo fica em `~/.specialist-agent` (ou `SA_HOME`), sem administrador: `agente/iniciar.mjs`, `agente/atual.json`, `agente/versoes/<v>/`, `agente.json`, `logs/`, `node/`.
R2. Comando no terminal: `~/.specialist-agent/bin/specialist-agent.cmd` no Windows; `~/.local/bin/specialist-agent` no Mac e no Linux.
R3. Primeira vez pelo `npx`: copia `dist`, `package.json`, `README.md` e `LICENSE` para `versoes/<v>`, grava o carregador e `atual.json`.
R4. `npx` com versão mais nova que a instalada atualiza. Versão igual ou mais velha usa a instalada.
R5. O primeiro `abrir` liga o início automático e, no Windows, cria o atalho na área de trabalho.
R6. O carregador abre a versão de `atual.json`. Se ela não importa, grava a anterior e abre a anterior.
R7. Agente no ar com versão mais velha que a do pacote é desligado e ligado de novo.
R8. A janela abre por `/entrar?c=<código de uso único>&ir=<caminho>`. O código secreto nunca vai no endereço.
R9. `abrir <itens>` resolve alvos e abre em `/?instalar=<ids>`. Alvo desconhecido: saída 1.
R10. `--sem-janela` liga o agente sem abrir a janela. `SA_SEM_INSTALAR` roda o agente do pacote, sem copiar.
R11. `agente iniciar` roda em primeiro plano; `--fundo` solta o processo e espera até 15 s. Porta ocupada por outro programa: saída 1.
R12. `agente parar` usa o código secreto de `agente.json`. `agente status` mostra versão no ar, versão instalada e o arquivo de registro.
R13. `agente configurar` só roda a partir de `versoes/<v>`. Aceita `--sem-inicio`, `--sem-atalho`, `--sem-protocolo`.
R14. Windows: atalhos `.lnk` em Programas, Área de Trabalho e Inicializar; entrada de desinstalar em `HKCU`; PATH do usuário; protocolo em `HKCU\Software\Classes`.
R15. Mac: app em `~/Applications`, LaunchAgent `br.com.specialistagent.agente`, applet para os links. Linux: `.desktop`, autostart XDG, `xdg-mime`.
R16. `agente remover` desliga o agente e tira atalhos, início automático e protocolo. `--tudo` apaga também `~/.specialist-agent`.
R17. `saude` só reconhece o agente quando `/saude` responde `app: specialist-agent`.

## Arquivos

- `packages/cli/src/commands/abrir.ts:22` — `cmdAbrir`
- `packages/cli/src/agente/abrir.ts:43` — `abrirGerenciador`
- `packages/cli/src/agente/caminhos.ts:29` — pastas e carregador
- `packages/cli/src/agente/instalacao.ts:173` — `configurar`; `:253` — `remover`
- `packages/cli/src/agente/sistemas.ts` — scripts por sistema
- `packages/cli/src/commands/agente.ts:23` — `cmdAgente`

## Testes

- `packages/cli/test/agente.test.ts` — atalhos, instalar, configurar e remover em pasta falsa
- `packages/cli/test/protocolo.test.ts` — registro do protocolo por sistema
- `.github/workflows/testar-instalacao.yml` — instalação de verdade nos três sistemas

## Falhas conhecidas

- `agente remover --tudo` apaga `~/.specialist-agent` inteiro, incluindo `biblioteca/`: skills e conectores guardados pelo controlador somem, e a mensagem diz que nada do que foi instalado saiu (`packages/cli/src/agente/instalacao.ts:274`, `packages/cli/src/commands/agente.ts:100`).
- O primeiro `abrir` liga o início automático e cria atalho sem perguntar; as opções `--sem-inicio` e `--sem-atalho` só existem em `agente configurar` (`packages/cli/src/agente/abrir.ts:38`).
