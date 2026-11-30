# Teste de instalação

> Estado: pronto · Área: operação

## O que faz

O workflow "Testar a instalação" instala o Specialist Agent de verdade, pelo mesmo comando do site, no Windows, no Mac e no Linux. Depois confere o agente instalado e desinstala. Roda a cada push em `main` e `v3`, em todo pull request e antes de cada versão.

## Regras

R1. É um workflow reutilizável (`workflow_call`). "Validar" o chama em todo pull request e a cada push em `main` e `v3`. "Lançar versão" o chama só quando `scripts/versao.mjs` decide lançar (`lancar == 'true'`), no commit que disparou o workflow. O input `ref` existe, mas nenhum dos dois o passa.
R2. Matriz de 4 casos: Ubuntu com Node do sistema; macOS com Node próprio; Windows com Node próprio; Windows com Node do sistema.
R3. "Node próprio" (`SA_NODE_PROPRIO=1`) faz o instalador baixar o Node.js oficial, como para quem não tem Node.
R4. `SA_NO_NET=1` desliga a rede do agente durante o teste.
R5. Gera o pacote com `npm pack -w specialist-agent` e passa o arquivo local em `SA_PACOTE`.
R6. Mac e Linux rodam `sh apps/web/public/instalar.sh`. Windows roda `instalar.ps1` no PowerShell 5.1. Com `SA_SEM_ABRIR=1`, a janela não abre. Nenhum caso usa `SA_SEM_INICIO`: o início automático é sempre criado e conferido.
R7. `scripts/conferir-agente.mjs` confere, com saída 1 em qualquer falha:

- `agente.json` tem o código secreto como texto de pelo menos 43 caracteres; no Mac e no Linux, permissão 600;
- agente no ar na versão de `agente/atual.json`, servindo a janela (`id="root"`) e o manifesto;
- cabeçalho `frame-ancestors 'none'`;
- API sem o código: 401; com `Origin` de outro site: 403; com `Host` de fora: 421;
- API com o código: `boot` responde com a versão instalada e um catálogo com mais de 50 itens;
- código de entrada abre a sessão (302) com cookie `HttpOnly; SameSite=Strict` e vale uma vez só (403 na segunda);
- o cookie não é o código secreto, não instala sem confirmação (403) e não abre janela nova (403);
- o agente não responde pelos 3 primeiros endereços IPv4 externos da máquina;
- existem: no Windows, o atalho do menu Iniciar, o do início automático, `bin\specialist-agent.cmd` e a entrada em Configurações > Aplicativos; no Mac, o app em `~/Applications` com ícone, o LaunchAgent e `~/.local/bin/specialist-agent`; no Linux, o `.desktop` do menu, o do autostart e `~/.local/bin/specialist-agent`.

R8. Depois roda `agente status` e `agente remover --tudo` pelo comando instalado e espera 8 segundos, porque no Windows a pasta só sai depois que o agente fecha.
R9. `conferir-agente.mjs --removido` confere que saíram `~/.specialist-agent/agente`, os mesmos arquivos da R7, a entrada de desinstalar (Windows) e a porta 47821.
R10. Em caso de falha, o log do agente é impresso.
R11. Permissão: `contents: read`. Sem segredos. Limite de 20 minutos por caso.

## Arquivos

- `.github/workflows/testar-instalacao.yml` — workflow; `:83` — espera antes do `--removido`
- `scripts/conferir-agente.mjs:24` — lista de atalhos; `:58` — checagem depois de remover; `:71` — checagens do agente no ar
- `apps/web/public/instalar.sh`, `apps/web/public/instalar.ps1` — instaladores
- `.github/workflows/validar.yml:6` — gatilhos; `:27` — chamada
- `.github/workflows/lancar-versao.yml:72` — chamada antes de lançar
- `packages/cli/src/agente/instalacao.ts:240` — `configurar`; `:535` — `remover`

## Testes

- O próprio workflow é o teste. Os instaladores não têm teste unitário.

## Falhas conhecidas

- O teste usa sempre o pacote local (`SA_PACOTE`): o caminho real, que lê `app.json` do site e baixa o `.tgz` da Release conferindo o sha256, nunca é exercitado.
- Em "Lançar versão", o pacote testado é o do commit que disparou, não o do commit de release, que nasce depois do `git pull --rebase` e do `versao.mjs --aplicar` (`.github/workflows/lancar-versao.yml:113-117`).
- O código secreto só tem o tamanho conferido (`scripts/conferir-agente.mjs:71`): nem formato nem entropia.
- Só os 3 primeiros IPv4 externos são testados, e nenhum IPv6 (`scripts/conferir-agente.mjs:100-101`).
- No Windows, o atalho da área de trabalho e os links `specialist-agent://` que `configurar` cria (`packages/cli/src/agente/instalacao.ts:268`, `:310`) não são conferidos na instalação nem na remoção (`scripts/conferir-agente.mjs:24`). A pasta `bin` no PATH do usuário (`packages/cli/src/agente/sistemas.ts:73`, `:91`) também não: o workflow chama o `.cmd` pelo caminho inteiro (`.github/workflows/testar-instalacao.yml:75`).- Depois de `remover --tudo`, só a saída de `~/.specialist-agent/agente` é conferida (`scripts/conferir-agente.mjs:59`); o Node próprio e os dados em `~/.specialist-agent`, que o remover apaga (`packages/cli/src/agente/instalacao.ts:579`, `:584`), não.
- O conector MCP, o controlador de contexto e uma instalação de item do catálogo não entram neste teste.
- `npm ci` roda os scripts de instalação das dependências (sem `--ignore-scripts`).
