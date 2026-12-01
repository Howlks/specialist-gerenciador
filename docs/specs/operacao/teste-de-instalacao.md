# Teste de instalação

> Estado: pronto · Área: operação

## O que faz

O workflow "Testar a instalação" instala o Specialist Agent de verdade, pelo mesmo comando do site, no Windows, no Mac e no Linux. Depois confere o agente instalado e desinstala. Roda a cada push em `main` e `v3`, em todo pull request e antes de cada versão.

## Regras

R1. É um workflow reutilizável (`workflow_call`). "Validar" o chama em todo pull request e a cada push em `main` e `v3`. "Lançar versão" o chama só quando `scripts/versao.mjs` decide lançar (`lancar == 'true'`), no commit que disparou o workflow. O input `ref` existe, mas nenhum dos dois o passa.
R2. Matriz de 4 casos, com os mesmos nomes de antes (`<sistema> (Node sistema|proprio)`): Ubuntu com o Node do sistema e `HOME` numa pasta com espaço e acento (`José da Conceição`, dentro de `RUNNER_TEMP`); macOS com um `node` em `~/.nvm/versions/node/v24.0.0/bin` (link para o Node 24) na frente do `PATH`; Windows com o Node 18 na frente do `PATH`; Windows com o Node do sistema e `USERPROFILE` na pasta com espaço e acento.
R3. Nenhum caso usa `SA_NODE_PROPRIO`. O Node próprio vem da recusa: o instalador não aceita o Node 18 (menor que 20) nem o `node` dentro de `/.nvm/` e baixa o Node.js oficial, como para quem não tem Node. O Node 18 e o link do nvm só ficam na frente do `PATH` no passo de instalar. O link do nvm é criado e entra no `PATH` só nesse passo; o Node 18, posto pelo `setup-node`, fica no `PATH` dos outros passos atrás do Node 24, então `npm ci`, `npm pack` e as conferências rodam no Node 24.
R4. `SA_NO_NET=1` desliga a rede do agente durante o teste. Fica assim: a atualização do agente tem teste de unidade, não este.
R5. Gera o pacote com `npm pack -w specialist-agent` e passa o arquivo local em `SA_PACOTE`. A pasta pessoal nova é gravada em `$GITHUB_ENV` por um passo `bash` depois do `npm pack` e antes de instalar (o nome é montado pelo Node, letra por letra), e vale para todos os passos seguintes: instalar, conferir, `agente status`, `remover` e `--removido`. No Windows, o passo também cria nela o menu Iniciar, a pasta Inicializar e a área de trabalho, e aponta `APPDATA` para lá: o Windows tira essas pastas de `%USERPROFILE%`, e o `GetFolderPath` devolve vazio para pasta que não existe, o que pularia os atalhos.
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
- existem: no Windows, o atalho do menu Iniciar, o do início automático (cada um apontando para um Node e um carregador que existem), `bin\specialist-agent.cmd` e a entrada em Configurações > Aplicativos; no Mac, o app em `~/Applications` com ícone, o LaunchAgent e `~/.local/bin/specialist-agent`; no Linux, o `.desktop` do menu, o do autostart e `~/.local/bin/specialist-agent`;
- com `--node=proprio`: existe `~/.specialist-agent/node`, o executável do processo do agente (pid de `/saude`) é o Node de lá e o comando no terminal aponta para ele; com `--node=sistema`: não existe `~/.specialist-agent/node` e o processo do agente roda fora de `~/.specialist-agent`.

R8. Depois roda `agente status` e `agente remover --tudo` pelo comando instalado (no Windows, pelo `pwsh`) e espera 8 segundos, porque no Windows a pasta só sai depois que o agente fecha.
R9. `conferir-agente.mjs --removido` confere que saíram `~/.specialist-agent/agente`, os mesmos arquivos da R7, a entrada de desinstalar (Windows) e a porta 47821.
R10. Em caso de falha, o log do agente é impresso.
R11. Permissão: `contents: read`. Sem segredos. Limite de 20 minutos por caso.

## Arquivos

- `.github/workflows/testar-instalacao.yml` — workflow; `:24` — matriz; `:76` — pasta pessoal com acento; `:147` — espera antes do `--removido`
- `scripts/conferir-agente.mjs:26` — lista de atalhos; `:61` — checagem depois de remover; `:74` — checagens do agente no ar; `:81` — qual Node o agente usa
- `apps/web/public/instalar.sh`, `apps/web/public/instalar.ps1` — instaladores
- `.github/workflows/validar.yml:6` — gatilhos; `:27` — chamada
- `.github/workflows/lancar-versao.yml:72` — chamada antes de lançar
- `packages/cli/src/agente/instalacao.ts:241` — `configurar`; `:534` — `remover`

## Testes

- O próprio workflow é o teste. Os instaladores não têm teste unitário.

## Falhas conhecidas

- O teste usa sempre o pacote local (`SA_PACOTE`): o caminho real, que lê `app.json` do site e baixa o `.tgz` da Release conferindo o sha256, nunca é exercitado. Não dá para servir isso localmente sem enfraquecer o instalador: ele só aceita endereço `https://github.com/...` (`apps/web/public/instalar.sh:121`, `apps/web/public/instalar.ps1:89`), e o repositório é privado, então a Release não baixa sem login.
- `SA_NODE_PROPRIO` não é usado por nenhum caso: só a recusa do Node (velho ou de gerenciador de versões) leva ao Node próprio.
- A pasta com acento só é testada com o Node do sistema: o Node próprio baixado para uma pasta com acento não roda em nenhum caso.
- Em "Lançar versão", o pacote testado é o do commit que disparou, não o do commit de release, que nasce depois do `git pull --rebase` e do `versao.mjs --aplicar` (`.github/workflows/lancar-versao.yml:113-117`).
- O código secreto só tem o tamanho conferido (`scripts/conferir-agente.mjs:74`): nem formato nem entropia.
- Só os 3 primeiros IPv4 externos são testados, e nenhum IPv6 (`scripts/conferir-agente.mjs:145-146`).
- No Windows, o atalho da área de trabalho e os links `specialist-agent://` que `configurar` cria (`packages/cli/src/agente/instalacao.ts:269`, `:311`) não são conferidos na instalação nem na remoção (`scripts/conferir-agente.mjs:26`). A pasta `bin` no PATH do usuário (`packages/cli/src/agente/sistemas.ts:73`, `:91`) também não: o workflow chama o `.cmd` pelo caminho inteiro (`.github/workflows/testar-instalacao.yml:138`).
- Depois de `remover --tudo`, só a saída de `~/.specialist-agent/agente` é conferida (`scripts/conferir-agente.mjs:62`); o Node próprio e os dados em `~/.specialist-agent`, que o remover apaga (`packages/cli/src/agente/instalacao.ts:578`, `:583`), não.
- O conector MCP, o controlador de contexto e uma instalação de item do catálogo não entram neste teste.
- `npm ci` roda os scripts de instalação das dependências (sem `--ignore-scripts`).
