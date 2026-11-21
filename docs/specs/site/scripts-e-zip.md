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
R5. Arquivos do Windows saem com BOM e CRLF. Os do Mac saem com permissão 755.
R6. Todo o texto dos scripts sai em ASCII. Aspas duplas, `$` e crase são tirados dos textos.
R7. O LEIA-ME lista os itens, os pulados por já estarem instalados e as frases do termo.
R8. Pré-requisitos (git, uv, node, ffmpeg, espeak, docker, claude) entram na ordem do pacote core.
R9. Item sem versão para o sistema vira aviso e entra na lista de pulados do script.
R10. `claude plugin marketplace add` repetido roda uma vez só e não conta como erro.
R11. No Windows, `claude mcp add ... -- npx` ganha `cmd /c` antes do `npx`.
R12. PyTorch com CUDA só no Windows com placa NVIDIA. Nos outros casos, CPU.
R13. Tipos `open`, `info` e `repo` só com mensagem contam como passo manual.
R14. A gaveta do item mostra as linhas do script daquele item, com o mesmo seletor de sistema.
R15. Falha ao gerar o `.zip` mostra aviso e não baixa nada.

## Arquivos
- `apps/web/src/features/setup/Scripts.tsx:48` — baixar e copiar
- `apps/web/src/features/instalador/windows.ts` — script do PowerShell
- `apps/web/src/features/instalador/mac.ts` — script do bash
- `apps/web/src/features/instalador/pacote.ts:55` — arquivos do `.zip`
- `apps/web/src/features/instalador/comum.ts:47` — `cmd /c` no MCP do Windows
- `apps/web/src/lib/scripts-externos.ts:51` — JSZip local
- `apps/web/src/features/gaveta/ScriptItem.tsx:12` — seletor de sistema

## Testes
- `apps/web/test/instalador.test.ts` — ASCII, marketplace, `cmd /c`, CUDA, `.bat`, LEIA-ME e nomes do `.zip`
- `apps/web/test/componentes.test.tsx` — download só depois do termo

## Falhas conhecidas
- Não há script para Linux. Quem usa Linux recebe o do Windows, porque `os` só guarda `win` ou `mac`. `apps/web/src/features/setup/Scripts.tsx:45`
- `radare2` tem `os.win = 1` e o comando `win` vazio: o script do Windows roda `powershell -Command ""` e marca como feito. `apps/web/src/features/instalador/windows.ts:37`
- Os scripts instalam o que estiver no HEAD de cada repositório. Não fixam commit nem conferem hash.
