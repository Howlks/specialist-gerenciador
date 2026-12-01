# Instaladores (`instalar.ps1` e `instalar.sh`)

> Estado: pronto · Área: site

## O que faz
Dois scripts servidos pelo site instalam o Specialist Agent na pasta do usuário, sem administrador.
O site mostra o comando de cada sistema, pronto para copiar.

## Regras
R1. Comandos: `irm <site>/instalar.ps1 | iex` no Windows; `curl -fsSL <site>/instalar.sh | sh` no Mac e no Linux.
R2. O comando mostrado segue o sistema do Meu PC, depois o do navegador, depois Windows. A pessoa pode trocar.
R3. Usa o Node do sistema se for 20 ou mais novo e o caminho não for de gerenciador de versões. O `.sh` recusa caminhos com `/.nvm/`, `/.fnm/`, `fnm_multishells`, `/.volta/`, `/.asdf/`, `/.n/`, `/.nodenv/` e `/mise/`. O `.ps1` recusa `\nvm`, `\fnm`, `\volta`, `\nodist`, `\scoop\apps\nvm`, `\mise\` e `\nvs\`, no caminho do Node e no destino de cada link desse caminho (o nvm do Windows deixa um link em `C:\Program Files\nodejs`).
R4. Sem Node do sistema que sirva, usa o Node próprio que já estiver em `~/.specialist-agent/node`, sem conferir a versão. Sem ele, baixa o oficial de `nodejs.org/dist/latest-v24.x`, confere o sha256 do `SHASUMS256.txt` e só então o põe em `~/.specialist-agent/node`.
R5. Reads `<site>/app.json` and requires: version `x.y.z`, a 64-hex sha256 and a URL `https://github.com/Howlks/specialist-gerenciador/releases/download/<tag>/<file>.tgz` or `https://github.com/HerbertJulio/specialist-agent/releases/download/<tag>/<file>.tgz` (the old name of this repository, which redirects here, kept for the owner transition). `Howlks/specialist-agent` is another repository and is refused. `<tag>` is `vX.Y.Z` and `<file>` only has letters, digits, `.`, `_` and `-`, starting with a letter or digit, so `\`, `%` and dot segments are refused. The URL check is case-sensitive in both scripts (the `.ps1` uses `-cnotmatch`) and is the same rule as `gerenciador/atualizacao-do-agente.md` R2.
R6. Baixa o `.tgz` da URL do `app.json` e confere o sha256. Se não bater, para antes de extrair o agente.
R7. Extrai o `.tgz` e move a pasta `package` para `~/.specialist-agent/agente/versoes/<versão>`. A versão vem do `package.json` do pacote. Antes, apaga a pasta da mesma versão.
R8. Roda `agente configurar` (atalhos, início automático, link `specialist-agent://`) e depois `abrir`.
R9. Variáveis: `SA_SITE` troca o site; `SA_PACOTE` usa um `.tgz` local e pula o download; `SA_NODE_PROPRIO` força o Node próprio; `SA_SEM_INICIO` não liga o início automático; `SA_SEM_ABRIR` não abre a janela.
R10. Mensagens em português ou inglês, pelo idioma do sistema. No Windows, também pelo fuso.
R11. O `.sh` baixa com `curl` (só https, TLS 1.2 ou mais novo). Sem `curl`, usa `wget --https-only`. Sem nenhum dos dois, para.
R12. O `.sh` atende `x64` e `arm64`, só em Mac e Linux, e exige `tar`. O `.ps1` atende `x64` e `arm64` e exige `tar.exe`.
R13. O `.ps1` fica só com ASCII: os acentos vão como `\uXXXX`. Na mensagem em português só o `\uXXXX` vira letra; a barra de um caminho (`\.specialist-agent\logs`) fica como está.
R14. Erro em qualquer passo para o script. A pasta temporária é apagada no fim, com sucesso ou com erro.
R15. O `.sh` avisa quando `~/.local/bin` não está no `PATH`.
R16. No celular (Meu PC ou navegador), o site mostra só o aviso `app.mobile`, sem comando.
R17. Abaixo do comando vem sempre o aviso `app.safe`. Fora do modo compacto, vêm também os três passos do sistema escolhido e o link para o código dos instaladores.

## Arquivos
- `apps/web/public/instalar.ps1:23` — `Texto`, a mensagem em português
- `apps/web/public/instalar.ps1:37` — `NodeDeGerenciador`; `:50`, escolha do Node no Windows
- `apps/web/public/instalar.ps1:86` — conferência do `app.json`; `:109`, versão e destino
- `apps/web/public/instalar.sh:78` — pastas de gerenciador de versões
- `apps/web/public/instalar.sh:116` — conferência do `app.json`
- `apps/web/src/features/app/links.ts:13` — comando por sistema
- `apps/web/src/features/app/useTemApp.ts:14` — sistema do comando
- `apps/web/src/features/app/ComandoInstalar.tsx:20` — seletor, copiar, aviso e passos
- `packages/cli/src/commands/agente.ts:94` — `agente configurar`

## Testes
- `.github/workflows/testar-instalacao.yml` — roda os scripts com `SA_PACOTE` e `SA_SEM_ABRIR`, sem `SA_NODE_PROPRIO`: Ubuntu com o Node do sistema e `HOME` com espaço e acento; Mac com um `node` em `~/.nvm` na frente do `PATH` (R3: baixa o Node próprio); Windows com o Node 18 na frente do `PATH` (R3: recusa e baixa o Node próprio); Windows com o Node do sistema e `USERPROFILE` com espaço e acento. Confere qual Node o agente usa no fim. Só roda chamado por `.github/workflows/validar.yml:28` e `.github/workflows/lancar-versao.yml:75`.
- `apps/web/test/logica.test.ts:173` — comando de cada sistema
- `apps/web/test/instaladores-agente.test.ts` — o que os scripts não podem fazer, lendo o texto deles. Só no Windows: roda no PowerShell a função das mensagens com todas as mensagens em português (R13) e a `NodeDeGerenciador` (R3)
- `apps/web/test/package-url-allowlist.test.ts` — R5: runs the real `node -e` check of the `.sh` and the `.ps1` pattern (and, on Windows only, real PowerShell) against the same accepted and refused URLs as the other three copies of the rule
- Sem teste do caminho que baixa da Release (R5, R6: o repositório é privado e o instalador só aceita endereço do GitHub; veja `operacao/teste-de-instalacao.md`), nem de `abrir` com janela, nem de `SA_NODE_PROPRIO`.

## Falhas conhecidas
- A Release precisa ser pública. Com o repositório privado, o download do `.tgz` sem login falha.
- O `.ps1` recusa pelo começo do nome: uma pasta como `C:\Users\voltaire` casa com `\volta` e o Node do sistema é trocado pelo próprio. `apps/web/public/instalar.ps1:46`
- Os atalhos guardam o caminho do Node escolhido (`process.execPath`). Se o Node do sistema mudar de lugar ou sair, os atalhos quebram; pelo `npx`, o Node de um gerenciador de versões é usado mesmo assim, só com o aviso de `nucleo/cli-abrir-e-agente.md` R25. `packages/cli/src/commands/agente.ts:102`
- O Node próprio nunca é atualizado nem tem a versão conferida. `apps/web/public/instalar.ps1:57`, `apps/web/public/instalar.sh:63`
- Sem assinatura: o sha256 vem do mesmo site que serve o script. O Node é conferido contra o `SHASUMS256.txt` do próprio `nodejs.org`, sem GPG.
- "Nada foi instalado" mente quando o Node próprio já foi baixado e posto em `~/.specialist-agent/node` antes. `apps/web/public/instalar.ps1:96`, `apps/web/public/instalar.sh:98`
- The `.ps1` accepts an uppercase sha256 (`-notmatch` and `-ne` are case-insensitive; only the URL uses `-cnotmatch`); the `.sh` refuses it. `apps/web/public/instalar.ps1:89`, `apps/web/public/instalar.sh:122`
- A versão do `package.json` vira nome de pasta sem conferir o formato nem se bate com `app.versao`. `apps/web/public/instalar.ps1:109`, `apps/web/public/instalar.sh:104`
- No `.ps1`, se a pasta da versão só for apagada em parte, o `Move-Item` é pulado sem aviso e o `configurar` roda sobre uma versão misturada. `apps/web/public/instalar.ps1:112`
- Com `wget`, `--https-only` só vale no modo recursivo e não há TLS mínimo: com `SA_SITE` em `http://`, o `app.json` vem sem https. `apps/web/public/instalar.sh:28`
- Erro sem mensagem própria: no `.sh`, o `set -e` encerra calado se falhar baixar, `tar`, `node -p`, `mv`, `configurar` ou `abrir`. `apps/web/public/instalar.sh:12`
- No `.ps1`, exceções de download, `Expand-Archive` e `Move-Item` sobem cruas: o `try` não tem `catch`. `apps/web/public/instalar.ps1:29`
- No `.ps1`, erro seguido de `return` termina com código 0: quem chama não percebe a falha. `apps/web/public/instalar.ps1:25`
