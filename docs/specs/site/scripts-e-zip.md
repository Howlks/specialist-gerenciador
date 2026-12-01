# Scripts e .zip no navegador

> Estado: parcial · Área: site

## O que faz

Gera, no navegador, os scripts que instalam o setup sem o gerenciador.
A pessoa baixa um `.zip` ou copia o script. Nada é enviado para fora.

## Regras

R1. Só há script para Windows (PowerShell) e Mac (bash). O sistema vem de `os` no estado local.
R2. Baixar e copiar exigem o termo aceito (`termo`). Sem ele, os botões ficam desligados.
R3. O `.zip` é montado com o JSZip local (`/vendor/jszip.min.js`), carregado só no clique.
R4. Arquivos do `.zip`: `.bat` e `.ps1` (Windows), `.command` e `.sh` (Mac) e o LEIA-ME. Nomes no idioma da página.
R5. O `.ps1` e o LEIA-ME saem com BOM e CRLF. O `.bat` sai com CRLF, sem BOM. O `.sh` e o `.command` saem com LF e permissão 755.
R6. Os scripts, o `.bat` e as linhas da gaveta saem em ASCII (`ascii()`: sem acento, aspas tipográficas viram `'`). O LEIA-ME não passa por `ascii()`.
R7. O LEIA-ME lista os itens, os pulados por já estarem instalados e as frases do termo.
R8. Pré-requisitos (git, uv, node, ffmpeg, espeak, docker, claude) entram na ordem do pacote core.
R9. Item sem versão para o sistema vira aviso e entra na lista de pulados do script.
R10. `claude plugin marketplace add` repetido roda uma vez só e não conta como erro.
R11. No Windows, `claude mcp add ... -- npx` ganha `cmd /c` antes do `npx`.
R12. No item com `{TORCH}`, a troca é `cuda` só no Windows com a marca `nvidia` salva. Nos outros casos, `cpu`.
R13. Tipos `open`, `info` e `repo` só com mensagem contam como passo manual.
R14. A gaveta do item mostra as linhas do script daquele item, com o mesmo seletor de sistema. Cada item começa sem marketplace visto, então o `marketplace add` dele sempre aparece.
R15. Falha ao gerar o `.zip` mostra aviso e não baixa nada.
R16. Texto de tela que entra entre aspas no script passa por `psq` (Windows) ou `shq` (Mac): `"` vira `'`, `$` e crase saem. O `shq` tira também a `\`.
R17. No Windows, item do tipo `cmd`: comando com ` -- ` vai inteiro dentro de `cmd /c "..."`. Com npx, fica `cmd /c "claude mcp add ... -- cmd /c npx ..."`.
R18. Itens `pip` e `repo` com `pipLocal` instalam com `uv pip install --upgrade --torch-backend=auto`. A marca salva não entra nesse comando.
R19. Os scripts trabalham em `~/SpecialistAgent` e gravam o log lá (`Start-Transcript` no Windows, `tee` no Mac).
R20. Pré-requisitos no Windows: winget, e `irm ... | iex` para uv e claude. O eSpeak NG não é instalado: só entra o link na lista. No Mac: brew, e `curl ... | bash` para claude. Sem `brew`, o script instala o Homebrew pelo script remoto dele.
R21. Itens `skilldir` e `repo` que já existem são atualizados com `git pull --ff-only`.
R22. Copiar sem acesso à área de transferência abre a prévia e seleciona o texto, com o aviso `copy.sel`.
R23. Lista vazia: no lugar dos botões aparece `set.allInst`. Baixar com a lista vazia avisa `dl.nothing`.
R24. A caixa "Prefere scripts?" vem aberta quando a pessoa não tem o app e fechada quando tem.
R25. Com `incl` ligado, os instalados voltam para a lista e o LEIA-ME fica sem pulados.
R26. Depois do download, o aviso `dl.done` cita o nome do LEIA-ME.

## Arquivos

- `apps/web/src/features/setup/Scripts.tsx:48` — baixar, copiar, 755 (`:56`) e caixa aberta (`:72`)
- `apps/web/src/features/setup/PainelInstalar.tsx:94` — `incl`, pulados e `principal`
- `apps/web/src/features/instalador/windows.ts` — script do PowerShell (`cmd /c` em `:35`, pip em `:42`)
- `apps/web/src/features/instalador/mac.ts` — script do bash (Homebrew em `:75`)
- `apps/web/src/features/instalador/pacote.ts:55` — arquivos do `.zip`, BOM e CRLF
- `apps/web/src/features/instalador/comum.ts:16-18` — `psq`, `shq`, `torch` e `winMcp` (`:47`)
- `apps/web/src/lib/scripts-externos.ts:51` — JSZip local e cópia com seleção (`:70`)
- `apps/web/src/features/gaveta/ScriptItem.tsx:12` — seletor de sistema e linhas do item (`:32`)

## Testes

- `apps/web/test/instalador.test.ts` — ASCII, marketplace, `cmd /c`, CUDA, `.bat`, LEIA-ME e nomes do `.zip`. BOM e CRLF só no `.ps1`; 755 e `.bat` sem conferência. O teste de CUDA passa sem conferir nada se o item com `{TORCH}` sumir (`:64`).
- `apps/web/test/componentes.test.tsx` — download só depois do termo

## Falhas conhecidas

- Não há script para Linux. Quem usa Linux recebe o do Windows, porque `os` só guarda `win` ou `mac`. `apps/web/src/features/setup/Scripts.tsx:45`
- `radare2` tem `os.win = 1` e o comando `win` vazio: o script do Windows roda `powershell -Command ""` e marca como feito. `apps/web/src/features/instalador/windows.ts:37`
- Os scripts instalam o que estiver no HEAD de cada repositório. Não fixam commit nem conferem hash. O Homebrew vem do HEAD do script remoto. `apps/web/src/features/instalador/mac.ts:77`
- A marca salva só vale no único item com `{TORCH}` (`catalog/catalog.json:2430`). Nos 11 itens `pip` e no `pipLocal`, `--torch-backend=auto` ignora a marca. `apps/web/src/features/instalador/windows.ts:42`, `apps/web/src/features/instalador/mac.ts:36`
- suspeita: `sw.installingX`, `sw.failX` e `sw.doneX` entram no script sem `psq`/`shq`. Uma tradução com `"` ou `$` quebraria o script. `apps/web/src/features/instalador/windows.ts:79`, `apps/web/src/features/instalador/windows.ts:84`, `apps/web/src/features/instalador/mac.ts:72`
