# Instaladores (`instalar.ps1` e `instalar.sh`)

> Estado: pronto · Área: site

## O que faz
Dois scripts servidos pelo site instalam o Specialist Agent na pasta do usuário, sem administrador.
O site mostra o comando de cada sistema, pronto para copiar.

## Regras
R1. Comandos: `irm <site>/instalar.ps1 | iex` no Windows; `curl -fsSL <site>/instalar.sh | sh` no Mac e no Linux.
R2. O comando mostrado segue o sistema do Meu PC, depois o do navegador, depois Windows. A pessoa pode trocar.
R3. Node: usa o do sistema se for 20 ou mais novo e não estiver em pasta de gerenciador de versões.
R4. Sem Node que sirva, baixa o oficial de `nodejs.org/dist/latest-v24.x` para `~/.specialist-agent/node` e confere o sha256 do `SHASUMS256.txt`.
R5. Lê `<site>/app.json` e exige: versão `x.y.z`, URL `https://github.com/(Howlks|HerbertJulio)/specialist-agent/releases/download/<tag>/<arquivo>.tgz` e sha256 de 64 hex.
R6. Baixa o `.tgz` da Release e confere o sha256. Se não bater, nada é instalado.
R7. Extrai em `~/.specialist-agent/agente/versoes/<versão>`.
R8. Roda `agente configurar` (atalhos, início automático, link `specialist-agent://`) e depois `abrir`.
R9. Variáveis: `SA_SITE` troca o site; `SA_PACOTE` usa um `.tgz` local e pula o download; `SA_NODE_PROPRIO` força o Node próprio; `SA_SEM_INICIO` não liga o início automático; `SA_SEM_ABRIR` não abre a janela.
R10. Mensagens em português ou inglês, pelo idioma do sistema. No Windows, também pelo fuso.
R11. O `.sh` só baixa por https com TLS 1.2 ou mais novo. Aceita `curl` ou `wget`.
R12. O `.sh` atende `x64` e `arm64`, em Mac e Linux. O `.ps1` atende `x64` e `arm64`.
R13. O `.ps1` fica só com ASCII: os acentos vão como `\uXXXX`.
R14. Erro em qualquer passo para o script com mensagem. A pasta temporária é apagada no fim.

## Arquivos
- `apps/web/public/instalar.ps1:37` — escolha do Node no Windows
- `apps/web/public/instalar.ps1:73` — conferência do `app.json`
- `apps/web/public/instalar.sh:59` — pastas de gerenciador de versões
- `apps/web/public/instalar.sh:90` — conferência do `app.json`
- `apps/web/src/features/app/links.ts:13` — comando por sistema
- `apps/web/src/features/app/ComandoInstalar.tsx:20` — seletor, copiar e passos

## Testes
- `.github/workflows/testar-instalacao.yml` — roda os dois scripts em Ubuntu, Mac e Windows, sempre com `SA_PACOTE`
- `apps/web/test/logica.test.ts` — comando de cada sistema
- Sem teste do caminho que baixa da Release.

## Falhas conhecidas
- A Release precisa ser pública. Com o repositório privado, o download do `.tgz` sem login falha.
- O `.ps1` não exclui Node do `mise`, `asdf` nem `nodenv`; o `.sh` exclui. `apps/web/public/instalar.ps1:37`
- Sem assinatura: o sha256 vem do mesmo site que serve o script. O Node é conferido contra o `SHASUMS256.txt` do próprio `nodejs.org`, sem GPG.
- No `.ps1`, se a pasta da versão não puder ser apagada, a versão antiga fica e o script segue sem avisar. `apps/web/public/instalar.ps1:97` (suspeita)
