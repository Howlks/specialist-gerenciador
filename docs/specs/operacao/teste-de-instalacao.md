# Teste de instalação

> Estado: pronto · Área: operação

## O que faz

O workflow "Testar a instalação" instala o Specialist Agent de verdade, pelo mesmo comando do site, no Windows, no Mac e no Linux. Depois confere o agente instalado e desinstala. Roda em todo pull request e antes de cada versão.

## Regras

R1. É um workflow reutilizável (`workflow_call`). Quem chama: "Validar" e "Lançar versão".
R2. Matriz de 4 casos: Ubuntu com Node do sistema; macOS com Node próprio; Windows com Node próprio; Windows com Node do sistema.
R3. "Node próprio" (`SA_NODE_PROPRIO=1`) faz o instalador baixar o Node.js oficial, como para quem não tem Node.
R4. `SA_NO_NET=1` desliga a rede do agente durante o teste.
R5. Gera o pacote com `npm pack -w specialist-agent` e passa o arquivo local em `SA_PACOTE`.
R6. Mac e Linux rodam `sh apps/web/public/instalar.sh`. Windows roda `instalar.ps1` no PowerShell 5.1. Com `SA_SEM_ABRIR=1`, a janela não abre.
R7. `scripts/conferir-agente.mjs` confere, com saída 1 em qualquer falha:

- código secreto de 256 bits em `agente.json`; no Mac e no Linux, permissão 600;
- agente no ar na versão do pacote, servindo a janela e o manifesto;
- cabeçalho `frame-ancestors 'none'`;
- API sem o código: 401; com `Origin` de outro site: 403; com `Host` de fora: 421;
- código de entrada abre a sessão com cookie `HttpOnly; SameSite=Strict` e vale uma vez só;
- o cookie não é o código secreto, não instala sem confirmação (403) e não abre janela nova (403);
- o agente não responde pelos endereços de rede da máquina;
- atalhos e início automático existem; no Windows, a entrada em Configurações > Aplicativos; no Mac, o ícone do app.

R8. Depois roda `agente status` e `agente remover --tudo` pelo comando instalado.
R9. `conferir-agente.mjs --removido` confere que saíram a pasta do agente, os atalhos, a entrada de desinstalar e a porta 47821.
R10. Em caso de falha, o log do agente é impresso.
R11. Permissão: `contents: read`. Sem segredos. Limite de 20 minutos por caso.

## Arquivos

- `.github/workflows/testar-instalacao.yml` — workflow
- `scripts/conferir-agente.mjs:58` — checagem depois de remover; `:71` — checagens do agente no ar
- `apps/web/public/instalar.sh`, `apps/web/public/instalar.ps1` — instaladores
- `.github/workflows/validar.yml:27` — chamada em pull request

## Testes

- O próprio workflow é o teste. Os instaladores não têm teste unitário.

## Falhas conhecidas

- O teste usa sempre o pacote local (`SA_PACOTE`): o caminho real, que lê `app.json` do site e baixa o `.tgz` da Release conferindo o sha256, nunca é exercitado.
- O conector MCP, o controlador de contexto e uma instalação de item do catálogo não entram neste teste.
- `npm ci` roda os scripts de instalação das dependências (sem `--ignore-scripts`).
