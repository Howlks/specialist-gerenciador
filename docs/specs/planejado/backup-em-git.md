# Cópia da configuração num repositório Git

> Estado: planejado · Área: núcleo

## O que faz

A biblioteca e os perfis do controlador de contexto hoje existem só neste computador. Com a cópia, a pessoa manda o que dá para guardar para um repositório Git dela, restaura noutra máquina com um comando e vê o histórico das mudanças. Chave, token, `.env` e caminho com dado pessoal nunca vão. A conta sincronizada pelo Drive (`nucleo/perfil-sincronizado-e-drive.md`) não muda.

## Regras

**Forma**
R1. Comando novo: `specialist-agent copia <enviar|trazer|historico> [url]` (apelido `backup`), com as opções `--simular`, `--sim` e `--todos`. Sem ação, ou com ação desconhecida: erro de uso e saída 1. Muda `nucleo/cli-comandos.md` R1, R14 e R16.
R2. O Specialist chama o `git` instalado (sem shell, `GIT_TERMINAL_PROMPT=0`, `core.autocrlf=false`). Não guarda usuário, senha nem token, e o único pedido de rede é o do próprio `git` ao remoto. Sem `git` no PATH, ou sem `user.name` e `user.email` no `git config` (só `enviar` precisa deles), o comando sai com 1 antes de qualquer mudança, dizendo o que falta. Não cria nome nem e-mail.
R3. A URL vem do argumento na primeira vez e vira `remoto` em `~/.specialist-agent/copia.json` (`{ versao: 1, remoto, ramo }`). Formatos aceitos: `https://host/caminho`, `ssh://[usuario@]host/caminho`, `git@host:caminho` e caminho absoluto de pasta. Recusadas, sem gravar nada: `http://`, `https://` com usuário, senha ou token no endereço, e `ssh://` com senha. Sem URL e sem `copia.json`: erro de uso. URL diferente da gravada: erro e nada muda. O `ramo` é o que o clone traz; remoto vazio usa `main`. A conferência de repositório aberto (R24) vem antes de gravar o `copia.json`.
R4. O clone de trabalho fica em `~/.specialist-agent/copia/`. Só o clone e o `copia.json` mudam antes da confirmação: o restante do disco fica igual até a pessoa confirmar (R13, R21). `agente remover --tudo` apaga os dois junto com o resto; o remoto não é tocado. Muda `gerenciador/arquivos-no-disco.md` R2 e R8.

**O que entra na cópia**
R5. A cópia tem `perfis.json` (o arquivo como está, se existir), `manifesto.json` (`versao: 1`, `guardados` e `ordens`) e `biblioteca/<ia>/<tipo>/<nome>` com o conteúdo de cada item, e um `.gitattributes` com `* -text`. Não entram `criados`, o `perfis` do manifesto (perfil ativo e `antes`), `conta/`, `registry.json`, `mcp-medidas.json` nem `catalog.json`.
R6. Só entram os itens guardados com alavanca `arquivo` ou `json` (`nucleo/controlador-biblioteca.md` R2). Os de `toml` e `flag` ficam de fora e são listados: o conteúdo deles está no arquivo da IA, não na biblioteca.
R7. Caminho no registro: o que está sob a pasta do usuário vira `~/...`, com `/`; `para` e as chaves de `ordens` ficam relativos à biblioteca. Item com `alavanca` ou `instrucoes` fora da pasta do usuário fica de fora.
R8. O item fica de fora, inteiro e com o motivo listado, se: algum arquivo se chama `.env`, `.env.*` (menos `.env.example`, `.env.sample` e `.env.template`), `*.pem`, `*.key`, `*.p12`, `*.pfx`, `id_rsa*` ou `id_ed25519*`; algum arquivo de texto ou campo do registro tem um segredo de formato conhecido (chave privada `-----BEGIN ... PRIVATE KEY-----`, `ghp_`, `gho_`, `ghs_`, `ghu_` ou `github_pat_` com 20 caracteres ou mais, `sk-` com 20 ou mais, `AKIA` com 16 maiúsculas ou dígitos, `xox[abprs]-`, `AIza` com 35, `Bearer ` com 20 ou mais); algum texto tem o caminho da pasta do usuário, com `/` ou `\`, sem diferenciar maiúscula; há link simbólico; ou há arquivo acima de 1 MiB (R10). `.git` e `node_modules` dentro do item não vão e não o tiram. `perfis.json` com o mesmo problema fica fora da cópia e é listado.
R9. Conector (`json`): a cópia guarda `command`, `args`, `url` e `type`; de `env` e `headers` guarda só as chaves, com `""` no valor. `args` e `url` passam pelo detector de R8.
R10. Limites de tamanho: 1 MiB (1048576 bytes) por arquivo, que é o de R8, e 50 MiB (52428800 bytes) no total dos itens que entram. Passando o do total, `enviar` sai com 1 e não faz commit.
R11. `enviar` recusa, com saída 1 e nada mudado: `manifesto.json` da biblioteca que existe e não lê como `versao: 1` (hoje `ler` o trata como vazio, e a cópia levaria a biblioteca vazia); remoto com commits e sem `manifesto.json` com `versao: 1` na raiz (o repositório é de outra coisa).

**Enviar**
R12. `enviar` imprime o plano antes de tudo: o que **entra**, **sai** (está no último commit e não está no envio) e **muda** (mesmo id, conteúdo ou registro diferente, sem contar `em`), o que **ficou de fora** com o motivo, e cada arquivo que vai, com caminho e tamanho. Ordem pelo id.
R13. Sem confirmação (`--simular` ou resposta diferente de sim), `enviar` sai com 0, sem commit e sem push; sem terminal interativo e sem `--sim`, sai com 1, também sem commit e sem push. A confirmação é no terminal: depois do plano, pergunta `[s/N]` como `nucleo/cli-instalar.md` R10; `--sim` responde sim sem perguntar; `--simular` só imprime o plano, sem perguntar. Enviar só lê a biblioteca e as pastas das IAs.
R14. Confirmado: (1) `fetch`; se o remoto tem commit que o clone não tem, sai com 1 mandando rodar `trazer`, e nunca usa push forçado; (2) troca o conteúdo do clone pelo envio, menos `.git`: o repositório fica igual ao último envio, o que saiu dele sai do repositório e o histórico guarda o que havia; (3) sem diferença contra o último commit, diz "nada mudou" e sai com 0; (4) commit com a identidade do `git config`; (5) `push`.
R15. O assunto do commit é `cópia: <n> itens, <m> perfis` (`m`: ids em `perfis.json`). O corpo traz uma linha por item, `+ <id>`, `- <id>` ou `~ <id>`, pela ordem do id.
R16. Falha no `push` (sem credencial, sem rede, recusado): sai com 1, mostra a saída do `git` e deixa o commit no clone; o próximo `enviar` tenta de novo.

**Trazer**
R17. `trazer` clona (primeira vez) ou faz `fetch` e avança o clone só em `--ff-only`. Remoto sem commit: erro "nada para trazer". `manifesto.json` ilegível ou com `versao` diferente de 1: erro e nada muda.
R18. A cópia é entrada não confiável. Item com `para` absoluto, com `..` ou com letra de unidade, ou com `alavanca` ou `instrucoes` que não começam por `~/` ou levam `..`, é recusado com erro e nada dele é gravado; os outros seguem.
R19. O plano de `trazer` lista, por item: **entra**; **já tem** (mesma `ia` e mesmo `id` no manifesto local, ou o destino de volta já existe: arquivo ou chave do conector); **IA ausente** (a IA não está presente nesta máquina). Os dois últimos são pulados. Dos que entram, mostra o `command` e os `args` inteiros de cada conector e avisa, nos que têm `env` ou `headers` vazios, "preencha antes de devolver". Lista também o roteador que será criado e o `perfis.json`: entra se não existe aqui; se existe, fica o local e o da cópia não é aplicado.
R20. `trazer` nunca apaga nem troca nada local: item guardado, arquivo no destino de volta, `perfis.json` e o que não está na cópia ficam como estão.
R21. Confirmado (como R13), grava cada item que entra em `~/.specialist-agent/biblioteca/<ia>/<tipo>/<nome>` (nome ocupado vira `-2`, `-3`, como `nucleo/controlador-biblioteca.md` R8), troca `~/` pela pasta do usuário desta máquina em `alavanca` e `instrucoes`, e anota no manifesto antes de gravar o conteúdo (como R4 de lá). O item que falha sai do manifesto, os outros seguem e a saída é 1. Sem `perfis.json` local, grava o da cópia. Com algo novo na biblioteca, cria o roteador e o registro do conector, como `nucleo/controlador-biblioteca.md` R12. O item volta ao contexto pelo `biblioteca devolver` de sempre. Muda `nucleo/controlador-biblioteca.md` R3.

**Histórico**
R22. `historico` não faz pedido de rede: lista, do mais novo ao mais velho, até 20 commits do clone (data, hash curto, assunto e as linhas do corpo); `--todos` lista todos. Sem `copia.json`, avisa que não há cópia e sai com 0.
R23. Nada de `conta/` nem da conta sincronizada entra no repositório, e a cópia não lê nem grava o Drive.
R24. `enviar` confere se o repositório é aberto antes de gravar o `copia.json` e antes de mudar o clone: roda `git -c credential.helper= ls-remote <url>` com `GIT_TERMINAL_PROMPT=0`, sem credencial. Saída 0 quer dizer que qualquer um lê: `enviar` sai com 1, diz que o repositório é aberto e não muda nada. Saída diferente de 0 segue. `ssh://`, `git@host:` e pasta não são conferidos, e o plano avisa "não deu para conferir se o repositório é privado". `trazer` e `historico` não conferem.
R25. Só `copia enviar` faz `push`. `biblioteca guardar`, `biblioteca devolver` e `perfil` nunca chamam o `git`.

## Arquivos

- `packages/cli/src/commands/copia.ts` — novo: `enviar`, `trazer` e `historico`, plano, pergunta `[s/N]` e saídas
- `packages/cli/src/args.ts:11` — comando `copia` e apelido; `:68` — opções aceitas; `packages/cli/src/run.ts:54` — distribuição; `packages/cli/src/help.ts:32` e `:177` — ajuda geral e por comando
- `packages/core/src/node/copia/instantaneo.ts` — novo: monta o envio a partir do manifesto, de `perfis.json` e da biblioteca (R5 a R11)
- `packages/core/src/node/copia/git.ts` — novo: chama o `git`, valida a URL, confere repositório aberto e guarda `copia.json` (R2 a R4, R14, R16, R17, R22, R24); o modelo de chamada é `packages/cli/src/pro/repo.ts:56-72`
- `packages/core/src/copia/segredos.ts` — novo, sem `node:`: o detector de R8 e a troca de caminho de R7
- `packages/core/src/node/controlador/biblioteca.ts:332` — novo `importar(guardado)`, que anota e grava como `guardar` (R21); `:68` — leitura que separa manifesto ilegível de vazio (R11)
- `packages/core/src/node/controlador/controlador.ts:430` — o objeto devolvido: o controlador expõe o envio e `importar`; `:219` — `garantirRoteador` (R21)

## Testes

- **Comando e remoto (R1 a R4):** `packages/cli/test/copia.test.ts` (novo) — ação desconhecida; URL com senha, `http://` e a de outra pasta recusadas; `ls-remote` do `git` falso com saída 0 em `https://`: `enviar` sai com 1 e não cria `copia.json`; com saída 128 segue; `ssh://` e pasta seguem com o aviso (R24); `biblioteca guardar`, `devolver` e `perfil` não chamam o `git` falso (R25); `git` falso ausente e sem `user.name`: saída 1 e casa igual (`fotografar`, fora de `copia/` e `copia.json`). `packages/cli/test/cli.test.ts` — `parseArgs` do `copia` e do `backup`.
- **O que entra (R5 a R11):** `packages/core/test/copia.test.ts` (novo) — casa falsa com skill, agente, conector com `env` e item `toml`/`flag`: o `toml` e o `flag` ficam de fora; caminho vira `~/`; um `.env`, uma chave `ghp_...`, a pasta do usuário num texto e um link simbólico tiram o item e entram no "ficou de fora"; `env` sai com `""`; manifesto corrompido faz `enviar` falhar sem commit; remoto de outro projeto é recusado.
- **Enviar (R12 a R16):** `packages/cli/test/copia.test.ts` — remoto `--bare` numa pasta temporária: sem confirmação nada é commitado; confirmado, o commit traz assunto e corpo de R15; 2º envio sem mudança diz "nada mudou"; remoto com commit novo recusa sem forçar; `push` recusado deixa o commit e o 2º envio manda; arquivo com CRLF volta igual byte a byte.
- **Trazer (R17 a R21):** `packages/cli/test/copia.test.ts` — outra casa falsa recebe os itens, com a pasta do usuário trocada; `já tem` e `IA ausente` não mudam nada; `perfis.json` local fica; cópia com `para` `../x` e `alavanca` fora de `~/` é recusada sem gravar; roteador criado; `biblioteca devolver` de um item trazido põe o arquivo de volta.
- **Histórico (R22, R23):** `packages/cli/test/copia.test.ts` — dois envios, a lista na ordem e `--todos`; sem `copia.json`, saída 0; nada de `conta/` na cópia.

## Falhas conhecidas

- Manifesto ilegível vale como vazio (`packages/core/src/node/controlador/biblioteca.ts:69-70`): sem a conferência de R11, um envio apagaria do repositório tudo o que a cópia já tinha.
- O registro guarda caminho absoluto, com o nome da pessoa: `para` e `alavanca.caminho` (`packages/core/src/node/controlador/biblioteca.ts:102-105`).
- A `descricao` do conector é o comando com os argumentos, ou a URL inteira (`packages/core/src/node/controlador/adaptador.ts:211`), e vai para o manifesto. A configuração do conector guardado fica em texto claro (`packages/core/src/node/controlador/biblioteca.ts:118`).
- A biblioteca não tem como receber um item de fora: só `guardar` anota no manifesto, e `mudar` não sai de `criarBiblioteca` (`packages/core/src/node/controlador/biblioteca.ts:82`, `:332`).
- Não existe módulo de `git` reaproveitável: a única chamada está no comando `pro`, dentro de `packages/cli` (`packages/cli/src/pro/repo.ts:56-72`).
- `agente remover --tudo` apaga `~/.specialist-agent` inteira, a biblioteca e o clone da cópia junto (`packages/cli/src/agente/instalacao.ts:568-584`). Os itens só ficam a salvo no remoto.
- Biblioteca e perfis não sincronizam entre computadores (`nucleo/controlador-perfis.md`, "Falhas conhecidas"; `nucleo/perfil-sincronizado-e-drive.md`, última falha): sai das duas listas quando esta spec entrar.
- O detector de R8 só acha formatos conhecidos: segredo de outro formato, ou em linha `chave = valor`, passa. O plano de R12 mostra cada arquivo antes de confirmar, e é a única defesa nesse caso (`packages/core/src/copia/segredos.ts`, novo).
- Fora desta spec: confirmar `enviar` e `trazer` na janela quando ela está aberta (hoje só o terminal pergunta) e a tela da cópia. Sem spec dona ainda (`planejado/tela-de-perfis.md` a deixa de fora).
- Fora desta spec: perfil ativo e `antes` na cópia. Sem spec dona ainda (`planejado/tela-de-perfis.md` a deixa de fora).
- Fora desta spec: itens `toml` e `flag` (conector e opções do Codex). Sem spec dona ainda.
- Fora desta spec: unir o `perfis.json` da cópia ao local, trazer um commit antigo, trocar de remoto e bit de executável. Nenhuma spec planejada é dona; o perfil recebido de fora já ganha id novo em `planejado/perfis-compartilhados.md` R13.
