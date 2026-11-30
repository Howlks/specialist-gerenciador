# CLI: abrir e agente

> Estado: pronto · Área: núcleo

## O que faz

`abrir` instala o agente local na pasta do usuário (na primeira vez), liga e abre o gerenciador. `agente` liga, desliga, mostra o estado, configura atalhos e remove. O servidor do agente está em `apps/gerenciador` (veja `docs/specs/gerenciador/`). Depois de instalado, o agente se atualiza sozinho e limpa `versoes/` (veja `docs/specs/gerenciador/atualizacao-do-agente.md`). O instalador do site está em `docs/specs/site/instaladores.md`.

## Regras

R1. Tudo fica em `~/.specialist-agent` (ou `SA_HOME`), sem administrador: `agente/iniciar.mjs`, `agente/atual.json`, `agente/versoes/<v>/`, `agente.json`, `logs/`, `node/`.
R2. Comando no terminal: `~/.specialist-agent/bin/specialist-agent.cmd` no Windows; `~/.local/bin/specialist-agent` no Mac e no Linux. No `.cmd`, o caminho dentro da pasta do usuário vai como `%USERPROFILE%` e um `%` do caminho vai dobrado: o arquivo fica só com ASCII e abre com acento no nome do usuário (`C:\Users\João`). Se ainda sobrar letra fora do ASCII (pasta fora do perfil), o `.cmd` passa o console para UTF-8 (`chcp 65001`) só enquanto o comando roda, volta para a página de antes e sai com o código do comando.
R3. Primeira vez pelo `npx`: copia `dist`, `package.json`, `README.md` e `LICENSE` para `versoes/<v>`, grava o carregador e `atual.json`.
R4. `npx` com versão mais nova que a instalada atualiza. Versão igual ou mais velha usa a instalada.
R5. A primeira cópia pelo `npx` roda `configurar` sem perguntar: início automático, protocolo `specialist-agent://` e, no Windows, atalho na área de trabalho. Na troca de versão vale o que está em `preferencias.json` (`--sem-inicio`, `--sem-atalho`, `--sem-protocolo`); sem esse arquivo, ou ilegível, volta tudo ligado (quem instalou na v3.2.0 com `--sem-*` e não tem o arquivo perde a escolha uma vez).
R6. O carregador abre a versão de `atual.json`. Se ela não importa, grava a anterior e abre a anterior.
R7. O agente do usuário é o processo que `agente.json` nomeia (`pid`) e que responde `/saude` na porta gravada nele, com o mesmo pid. Outro programa na porta, ou o agente de outro usuário, não conta e nunca recebe o código secreto. Agente no ar com versão mais velha que a do pacote é desligado (com o código de `agente.json`) e ligado de novo; se ele não desliga, `abrir` sai com 1 (`nao-desligou`) em vez de fingir que abriu a versão nova.
R8. A janela abre por `/entrar?c=<código de uso único>&ir=<caminho>`. O código secreto nunca vai no endereço.
R9. `abrir <itens>` resolve alvos e abre em `/?instalar=<ids>`. Alvo desconhecido: saída 1.
R10. `--sem-janela` liga o agente sem abrir a janela. `SA_SEM_INSTALAR` roda o agente do pacote, sem copiar.
R11. `agente iniciar` roda em primeiro plano; `--fundo` solta o processo e espera até 15 s. Porta ocupada por outro programa (ou usuário): o agente tenta as `FAIXA_DE_PORTAS` (10) portas seguintes e grava a que usou em `agente.json`; no Windows, `EACCES` (faixa reservada) também passa para a seguinte. Faixa toda ocupada: saída 1. Se o agente já está no ar (trava, R23), `agente iniciar` diz isso e sai com 0.
R12. `agente parar` usa o código secreto de `agente.json`; sem agente no ar, diz "O agente já está desligado." e sai com 0; se o agente não pode ser achado pelo estado mas existe (a trava tem um processo vivo, ou o `agente.json` está ilegível e um agente responde na porta padrão), não desliga nada, avisa e sai com 1; se o desligamento falha, sai com 1. `agente status` mostra versão no ar, versão instalada e o arquivo de registro.
R13. `agente configurar` só roda a partir de `versoes/<v>`. Aceita `--sem-inicio`, `--sem-atalho`, `--sem-protocolo`.
R14. Windows: atalhos `.lnk` em Programas, Área de Trabalho e Inicializar; entrada de desinstalar em `HKCU`; PATH do usuário; protocolo em `HKCU\Software\Classes`. Sem o atalho pedido (`--sem-atalho`, `--sem-inicio`), o da área de trabalho e o de Inicializar que uma configuração anterior criou saem. Pasta especial que não existe na hora (a área de trabalho redirecionada para um lugar fora do ar, por exemplo) não para o script: o atalho de lá é pulado, o script escreve `SEM-PASTA <Programs|Desktop|Startup>` e o `configurar` mostra um aviso para cada uma, só cita o atalho que foi criado e, sem a pasta Inicializar, não diz que o agente liga sozinho. O PATH do usuário é lido e gravado cru, pelo registro, com o tipo que já tem: entradas como `%USERPROFILE%\bin` continuam com a variável. A pasta `bin` só entra se ainda não está lá; nesse caso o valor de antes fica em `~/.specialist-agent/path-antes.txt` e o `configurar` diz que o PATH mudou. Com o PATH do usuário ausente ou vazio não há valor de antes: o `path-antes.txt` de uma instalação anterior é apagado e o `configurar` diz que o PATH mudou sem citar o arquivo. Todo caminho entra nos scripts entre aspas simples, com cada aspa simples de dentro dobrada: a reta e as quatro curvas que o PowerShell também aceita (U+2018, U+2019, U+201A e U+201B). Os scripts do PowerShell (o de configurar e o de remover) escrevem em UTF-8 e sem o registro de progresso; quando o de configurar para num erro, a mensagem do erro vai como texto simples para o stderr, o script sai com 1 e o comando mostra essa mensagem.
R15. Mac: app em `~/Applications`, LaunchAgent `br.com.specialistagent.agente`, applet para os links. Linux: `.desktop`, autostart XDG, `xdg-mime`.
R16. `agente remover` desliga o agente (no ar e sem conseguir desligar, ou existente mas não achado pelo estado como em R12, recusa e sai com 1, sem apagar nada) e tira atalhos, início automático e protocolo. Sem `--tudo`, apaga `agente/` (todas as versões), `node/` e o comando no terminal; no Windows, `bin/` e `node/` saem uns 2 s depois, por um `cmd` à parte. Ajustes, logs e `agente.json` ficam. `--tudo` apaga `~/.specialist-agent` inteiro, mas recusa (saída 1, antes de desligar o agente) se há item guardado na biblioteca, item desligado em `disabled/`, `perfis.json`, `lixeira/` ou `conta/` com conteúdo, ou arquivo ilegível (conta como cheio). A recusa só cita o que existe. `conta/` guarda `perfil.json` e `dispositivo.json` mesmo depois de sair da conta: quem entrou uma vez só usa `--tudo` apagando a pasta à mão (decisão conservadora). Antes de apagar, `--tudo` tira das IAs o conector e a skill do roteador que o agente criou; confere o arquivo de todas as IAs antes de tirar de qualquer uma, e um ilegível para tudo sem mudar nada. O que a pessoa mudou depois fica.
R17. `saude` só reconhece o agente quando `/saude` responde `app: specialist-agent`.
R18. Instalador do site: extrai o `.tgz` em `versoes/<v>`, roda `agente configurar` (com `--sem-inicio` se houver `SA_SEM_INICIO`) e depois `abrir` pelo carregador (com `--sem-janela` se houver `SA_SEM_ABRIR`). Nesse caminho, `abrir` não copia nem reconfigura.
R19. Pacote sem `dist/interface/index.html`, fora de `versoes/<v>` e sem carregador: `abrir` diz que o pacote não tem a janela e sai com 1.
R20. Sem código de entrada ou sem conseguir abrir a janela, `abrir` mostra `Abra no navegador: <url>` e sai com 0.
R21. `agente` sem ação é `status`. Sinônimos: `start`/`ligar`, `stop`/`desligar`, `estado`, `setup`, `desinstalar`/`uninstall`. Ação desconhecida: erro de uso.
R22. `pedirAoAgente` (usado pelo conector MCP) manda `POST /api/pedido {ids}` com o código secreto, só ao agente do estado (R7). Sem `agente.json`, sem agente no ar ou com erro, devolve `false`.
R23. Um agente por usuário: ao subir, o agente pega a trava `agente.json.lock` (guarda o pid, criada de forma exclusiva); se o pid dela está vivo, o segundo não sobe (erro `AGENTE_JA_NO_AR`), mesmo com o `agente.json` ilegível. Trava de processo morto é tomada. A trava sai ao desligar. Qualquer falha de subida (trava, gravar o estado, `listen`) vai ao `logs/agente.log` com a causa, sem a pasta do usuário.
R24. `agente remover` no Windows: a pasta `agente/` muda de nome (`agente.saindo`) antes de tudo; a troca é tentada 8 vezes, em cerca de 4 segundos, porque o antivírus segura arquivos por instantes; se ainda falha (arquivo em uso), o comando sai com 1 e nada mudou. O script que tira atalhos, protocolo, a entrada em Aplicativos e o PATH confere o que ficou e sai com 1, com uma linha para cada sobra. Pasta especial que não existe na hora não é sobra: os atalhos das outras pastas saem, o script escreve `SEM-PASTA <nome>` e o comando avisa que, se havia um atalho lá, ele ficou. Com sobra, ou com o PowerShell sem terminar, a pasta volta ao nome de antes, nenhuma pasta é apagada e o comando sai com 1 dizendo "A remoção parou no meio", o que ficou e o que já saiu.
R25. O `configurar` avisa quando o Node dos atalhos está na pasta de um gerenciador de versões (nvm, fnm, volta, nodist, mise, asdf, n, nodenv, nvs, com ou sem o ponto na frente, ou `fnm_multishells`), olhando o caminho e o destino do link: se essa versão sair, os atalhos param de abrir. O Node que fica dentro de `~/.specialist-agent/node` (o que o instalador do site traz) nunca gera o aviso, mesmo com uma pasta acima chamada como um gerenciador (um usuário de nome `Volta`, por exemplo). O Node do Homebrew não entra na lista.

## Arquivos

- `packages/cli/src/commands/abrir.ts:22` — `cmdAbrir`; `:37` — `abrirEm` e as saídas
- `packages/cli/src/agente/abrir.ts:32` — `garantirInstalacao`; `:47` — `abrirGerenciador`; `:77` — `pedirAoAgente`
- `packages/cli/src/agente/caminhos.ts:29` — pastas e carregador
- `packages/cli/src/agente/processo.ts` — `saude`, `agenteDoEstado`, `agenteSemEstado`, `esperarAgente`, `desligar`
- `apps/gerenciador/src/agente/estado.ts` — `pegarTrava`, `soltarTrava`, `donoDaTrava`
- `packages/cli/src/agente/instalacao.ts:223` — `configurar`; `:293` — `nodeDeGerenciador`; `:434` — `remover`
- `packages/cli/src/agente/sistemas.ts` — scripts por sistema; `:42` — `comandoWindows`; `:64` e `:82` — PATH do usuário; `:161` — `scriptRemoverWindows`
- `packages/cli/src/commands/agente.ts:23` — `cmdAgente`
- `apps/web/public/instalar.sh:102` — extrai, configura e abre (o `instalar.ps1` faz o mesmo)

## Testes

- `packages/cli/test/agente.test.ts` — atalhos, instalar, configurar e remover em pasta falsa; o `.cmd` com acento (R2), o aviso do PATH e do Node (R14, R25) e a remoção que para (R24). Só no Windows: roda o `.cmd` de verdade numa pasta com acento e roda o PowerShell do PATH numa chave de registro só do teste
- `packages/cli/test/protocolo.test.ts` — registro do protocolo por sistema
- `.github/workflows/testar-instalacao.yml` — instalação de verdade nos três sistemas, pelo instalador do site (R18), não pelo `npx`
- `packages/cli/test/abrir.test.ts` — `abrirGerenciador` e `cmdAgente` (`parar`, `remover`) com agente falso, as preferências na troca de versão, o código só ao pid do estado (R7, R22) e a recusa sem o estado (R12)
- `apps/gerenciador/tests/agente/agente.test.ts` — trava (R23), faixa de portas e o registro da falha de subir

## Falhas conhecidas

- Quem instalou na v3.2.0 com `--sem-inicio`, `--sem-atalho` ou `SA_SEM_INICIO` não tem `preferencias.json`: a primeira atualização pelo `npx` liga tudo de novo. A primeira cópia também liga início automático e atalho sem perguntar (padrão de propósito; decisão do Herbert).
- O script de remover do Windows inteiro (atalhos, chaves e PATH de verdade) não roda nos testes: só o instalador do workflow o exercita, e ele não remove.
- `--sem-atalho` apaga `Specialist Agent.lnk` da área de trabalho pelo nome, sem conferir se o atalho é o do agente (`packages/cli/src/agente/sistemas.ts:118`).
