# Gerenciador do Specialist Agent (Windows, Mac e Linux)

*In English: [APP.md](APP.md) (a versão de referência).*

O gerenciador é um gerenciador de pacotes de IA, no estilo dos gerenciadores de mods de jogos. Ele mostra tudo o que está instalado no Claude Code e no computador, avisa o que tem atualização, o que foi descontinuado e o que está parado, e deixa ligar, desligar, atualizar e remover com um clique.

Ele tem duas partes:

- **o agente local**, um pequeno programa em Node.js que fica na pasta do usuário e é quem instala, atualiza e remove coisas no computador. Ele só escuta no endereço local `127.0.0.1`, porta 47821;
- **a janela**, feita em React, que o agente entrega ao navegador. Ela abre numa janela própria do Chrome, do Edge ou do Brave (ou no navegador padrão) e, no Chrome e no Edge, pode ser instalada como app.

Não há loja, conta de desenvolvedor, instalador assinado nem administrador no caminho, e por isso nenhum aviso de segurança aparece durante a instalação.

## Como instalar

| Onde | Comando |
|---|---|
| Windows (PowerShell) | `irm https://specialistagent.com.br/install.ps1 \| iex` |
| Mac e Linux (Terminal) | `curl -fsSL https://specialistagent.com.br/install.sh \| sh` |
| Quem já tem Node.js 20 ou mais novo | `npx specialist-agent open` |

O site mostra o comando certo para o sistema de quem visita. O instalador (o código está em `apps/web/public`):

1. sempre usa um Node.js próprio em `~/.specialist-agent/node`, só para o agente, nunca o do computador, que pode mudar de lugar ou sumir e quebrar os atalhos. Ele baixa o Node.js oficial de `nodejs.org/dist/latest-v24.x`, confere com o `SHASUMS256.txt` e, a cada execução, troca por um mais novo quando sai. A única exceção é o Linux com musl (Alpine), onde o Node.js oficial não roda: lá ele usa o Node.js do computador, se for 20 ou mais novo. Uma instalação feita antes com o Node.js do computador continua funcionando até o instalador rodar de novo;
2. lê o `/app.json` do site (versão, endereço do pacote e sha256), baixa o pacote das Releases do GitHub (só aceita um endereço deste repositório) e confere o sha256. O site e o pacote vêm do mesmo repositório: o sha256 pega um download quebrado ou trocado, não um repositório comprometido;
3. guarda o pacote em `~/.specialist-agent/agent/versions/<versão>` e roda `specialist-agent agent setup`, que cria o atalho, o início automático e o comando no terminal;
4. liga o agente e abre a janela.

| | Windows | Mac | Linux |
|---|---|---|---|
| Atalho | Menu Iniciar e área de trabalho | `~/Applications/Specialist Agent.app` (aparece no Launchpad) | menu de aplicativos |
| Liga quando você entra no sistema | Pasta Inicializar | LaunchAgent `br.com.specialistagent.agente` | `~/.config/autostart` |
| Comando `specialist-agent` no terminal | `~\.specialist-agent\bin`, somado ao PATH do usuário | `~/.local/bin` | `~/.local/bin` |
| Desinstalar | **Configurações > Aplicativos** ou `specialist-agent agent uninstall` | `specialist-agent agent uninstall` | `specialist-agent agent uninstall` |

O `uninstall` tira o agente, os atalhos e o início automático. Com `--all-data`, ele também apaga os ajustes e o log, e tira das suas IAs a skill `specialist-router` e o conector `specialist-agent`; sem ele, os dois ficam. As skills, plugins e programas que o gerenciador instalou ficam onde estão.

## Segurança

Todo programa que instala coisas precisa de cuidado. O agente segue estas regras, e a Action **Install test** confere cada uma depois de uma instalação de verdade no Windows, no Mac e no Linux:

- **Só no computador.** O servidor escuta em `127.0.0.1`, não na rede. Um pedido com outro `Host` (o truque de DNS rebinding) recebe 421, e um pedido feito por outro site (cabeçalhos `Origin` e `Sec-Fetch-Site`) recebe 403.
- **Código secreto.** A instalação cria um código de 256 bits em `~/.specialist-agent/agent.json`, que só o usuário pode ler (permissão 600 no Mac e no Linux). Sem ele, a API responde 401. A janela entra com um código de uso único que dura 2 minutos e vira um cookie `HttpOnly` e `SameSite=Strict`, derivado do código secreto (o cookie não pode ser usado no lugar dele): o código secreto nunca aparece num endereço nem na lista de processos. O terminal só manda o código para o processo que o `agent.json` indica (pid) e, com a porta 47821 ocupada, o agente liga numa das 9 seguintes e anota a porta.
- **Toda mudança confirmada na janela.** Instalar, atualizar, ligar, desligar, remover, voltar versão, aceitar um comando de marketplace e reiniciar na versão nova só rodam com a chave da janela, que chega uma vez no `#` do endereço de entrada e vai no cabeçalho `X-SA-Window` (ela fica na memória e no armazenamento deste endereço, nunca num cookie). Sem ela, o pedido vira um plano pendente que a janela mostra para o usuário confirmar, e a chamada responde 403. Só o terminal (o código secreto) abre uma janela nova ou desliga o agente.
- **Janela fechada.** Política de conteúdo (CSP) rígida, `frame-ancestors 'none'` e `X-Frame-Options: DENY` (ela não abre dentro de outro site), além de `Cross-Origin-Opener-Policy` e `Cross-Origin-Resource-Policy`.
- **Só o que está no catálogo.** A janela pede "instale este item do catálogo", nunca um comando solto, e cada argumento é conferido antes do uso. Pedidos que vêm de fora (link `specialist-agent://` do site, conector MCP) só abrem o plano ou a confirmação: nada é instalado, removido ou desligado sem o usuário confirmar na janela.
- **Sem administrador.** O agente roda como o usuário, na pasta do usuário.
- **Pacote conferido.** Instalar e atualizar só baixam das Releases deste repositório e conferem o sha256 publicado pelo site. A Release também leva o `SHA256SUMS.txt` e a lista de componentes (`.sbom.cdx.json`, CycloneDX), e o npm recebe o mesmo arquivo.

## Telas

| Tela | O que tem |
|---|---|
| Instalados | Plugins, mods, skills, conectores MCP e programas, com versão, estado e usos em 30 dias. Chave para ligar e desligar, atualizar, abrir a pasta e remover. |
| Na web | Gera o arquivo de cada skill instalada para enviar ao Claude.ai, guarda a lista do que foi levado e gera de novo depois de uma atualização. |
| Descobrir | O catálogo inteiro, com filtros por categoria, tipo e "Roda no meu PC". |
| Packs | Os packs separados por tema (Terminal e mods, Jogos, Design, Vídeo, Programação, IA no PC, Engenharia reversa), com o progresso de cada um e o botão "Instalar o que falta". |
| Uso | Quais skills, plugins, conectores e agentes você mais usa, e o que está ligado sem uso (com o custo em tokens). |
| Fila | Cada instalação, atualização ou mudança com seus passos, o log ao vivo, cancelar, os passos manuais e as novidades de cada atualização. |
| Meu PC | Placa de vídeo, memória, o que roda bem e as ferramentas que já estão no computador. |
| Ajustes | Idioma (automático, português ou inglês), tema, pasta dos programas, verificação automática, avisos, atualizar sozinho e como desinstalar. |

Sem o agente rodando (computador recém-ligado, agente desligado), a janela instalada como app mostra como ligar de novo, em vez de uma página de erro.

### Como cada coisa é ligada e desligada

| Tipo | Desligar | Ligar | Remover |
|---|---|---|---|
| Plugin e mod | `claude plugin disable` | `claude plugin enable` | `claude plugin uninstall` |
| Skill em `~/.claude/skills` | a pasta vai para `~/.specialist-agent/disabled/skills` | a pasta volta | a pasta vai para a lixeira do app |
| Conector MCP | a configuração fica guardada em `~/.specialist-agent/disabled/mcp.json` e sai do Claude Code | a mesma configuração volta para o `~/.claude.json` | `claude mcp remove`, com uma cópia da configuração guardada pelo app |
| Pasta em `~/SpecialistAgent` | (nenhum) | (nenhum) | a pasta vai para a lixeira do app |

O que a janela ou o terminal remove volta com `specialist-agent remove --undo`, até você esvaziar a lixeira do app em Ajustes.

### Como ele sabe que tem atualização

- Plugins e mods: atualiza os marketplaces (`claude plugin marketplace update`) e compara a versão instalada com a do marketplace. Sem versão, compara o commit.
- Skills e pastas que vieram do GitHub: compara o commit local com o do GitHub (`git ls-remote`).
- Programas instalados pelo npm: a versão exata que o catálogo instala, ou `npm outdated -g` quando ele não fixa uma.
- Um projeto arquivado no GitHub vira "Descontinuado". Sem mudanças há mais de um ano, ele vira "Parado". Esses dois vêm do catálogo, que o robô atualiza toda semana.

### Voltar versão, ignorar versão e novidades

- **Voltar versão.** Antes de cada atualização, o agente guarda a versão em uso de cada item em `~/.specialist-agent/previous-versions.json` (até 5 por item): o commit do git (skills e pastas), a versão do npm, as versões pip dos pacotes do item e a versão do plugin ou do programa, junto com o código `SA-` do plano. O botão **Voltar versão** (na gaveta do item) e o comando `specialist-agent rollback <id>` mostram para qual versão ele volta; a volta só roda depois da sua confirmação, na janela ou no terminal. Skills e pastas voltam com `git reset --keep <commit>` (ele recusa se houver mudança local, nada é apagado), programas do npm com `npm install -g pacote@versão`, pacotes pip com as versões guardadas. Plugins e programas do sistema não têm como fixar uma versão: o gerenciador abre a página da versão no GitHub para você baixar.
- **Ignorar uma versão.** Na gaveta de um item com atualização, **Ignorar a versão X** esconde o aviso até sair uma versão diferente de X. **Voltar a avisar** desfaz.
- **Novidades.** Na gaveta e em cada atualização na **Fila**, **O que mudou** busca as notas da Release no GitHub (tag `v<versão>`, depois `<versão>`) só quando você abre. Para itens que atualizam por commit, aparece o link de comparação (`/compare/<antes>...<depois>`). As notas aparecem como texto simples.

### Atualização do próprio agente

O agente lê o `/app.json` do site 30 segundos depois de ligar e a cada 6 horas. Com uma versão nova, ele baixa o pacote da Release, confere o sha256 e guarda ao lado da versão em uso. Com **Atualizar sozinho** ligado (o padrão), a troca acontece assim que ninguém estiver usando: nenhuma janela aberta e nada na fila. Com a janela aberta, aparece **Reiniciar e atualizar**. A janela recarrega sozinha na versão nova.

A versão anterior continua guardada. Se a nova nem abrir, o carregador (`~/.specialist-agent/agent/start.mjs`) volta para a anterior. Rodando sem instalar (pelo código, ou pelo `npx` com `SA_NO_INSTALL`), a janela só avisa e mostra como atualizar.

### Uso das skills

O gerenciador lê o histórico que o próprio Claude Code guarda no computador (`~/.claude/projects`) e conta as skills, comandos, agentes e conectores usados por dia. Ele só lê o que é novo desde a última vez e guarda o resumo em `~/.specialist-agent/usage.json`. Nada sai do computador.

## Na web (Claude.ai e Claude Code na web)

O Claude.ai não tem API para outro app instalar, listar ou remover skills, plugins ou conectores na conta do usuário. Então o caminho é este:

- O gerenciador gera um `.zip` por skill (a pasta com o `SKILL.md`, sem `.git` nem `node_modules`) na pasta `~/SpecialistAgent/Para a web`. Para um plugin, ele gera um `.zip` para cada skill dentro dele.
- O usuário envia uma vez no Claude.ai, em **Personalizar › Skills › +**, com a execução de código ligada. Funciona em todos os planos.
- A skill enviada ao Claude.ai também funciona nas sessões do Claude Code na web.
- Para remover, o usuário remove no Claude.ai e clica em **Tirar da lista** no gerenciador. Depois de uma atualização, use **Enviar de novo** e envie o arquivo novo.
- Comandos, agentes e conectores de um plugin não vão por arquivo. Os conectores são adicionados no Claude.ai em **Personalizar › Conectores**. No Claude Code na web, o repositório pode levar as skills em `.claude/skills` e os conectores em `.mcp.json`; plugins declarados no repositório não são instalados sozinhos na nuvem.
- Equipes (Team e Enterprise) têm mais um caminho: o dono da organização sincroniza um marketplace de plugins do GitHub (repositório privado) e escolhe o que fica disponível ou instalado para todos.

A lista do que foi levado fica em `~/.specialist-agent/web.json`.

## Links do site

O site nunca fala com o agente. Os botões **Instalar com um clique** e **Remover** abrem um link `specialist-agent://`, que o sistema entrega ao agente:

| Link | O que abre no gerenciador |
|---|---|
| `specialist-agent://install?ids=superpowers,context7` | o plano de instalação |
| `specialist-agent://install?ids=combo%3Aia-local` | o plano do pack inteiro |
| `specialist-agent://install?ids=SA-...` | o plano de um setup grande montado no site |
| `specialist-agent://remove?ids=ollama` | a confirmação de remover |
| `specialist-agent://disable?ids=context7` | a confirmação de desligar |

- **Só para o usuário.** O `agent setup` (que os instaladores chamam) registra o link na conta do usuário: `HKCU\Software\Classes\specialist-agent` no Windows, um pequeno app com `CFBundleURLTypes` dentro de `~/.specialist-agent/agent` no Mac (feito com o `osacompile` do próprio sistema) e `~/.local/share/applications/specialist-agent-link.desktop` com `x-scheme-handler/specialist-agent` no Linux. Nada vai para o computador inteiro. Para não registrar: `specialist-agent agent setup --no-protocol`. O `agent uninstall` tira o registro.
- **Agentes antigos.** A versão 3.2.0 conhece essas ações só pelos nomes em português, então não abre os links do site: atualize ou reinstale.
- **Lista permitida.** O comando `specialist-agent link <link>` só aceita as três ações, o parâmetro `ids` e alvos que existem no catálogo (`id`, `combo:<id>` ou um código `SA-`). Qualquer coisa a mais (outro parâmetro, usuário, porta, `#`, um argumento a mais ou uma opção) recusa o link inteiro.
- **Sempre com confirmação.** O link liga o agente, se ele estiver desligado, e abre a janela no plano ou na confirmação. Nada é instalado, removido ou desligado antes do clique do usuário.
- **Sem o link.** Se a página não perder o foco logo depois do clique (agente antigo ou não instalado), o site mostra o caminho de sempre: `http://127.0.0.1:47821/?install=...` (ou `?code=SA-...`, `?remove=...`, `?disable=...`) e como instalar. Assim como as ações do link, esses endereços ainda levam os nomes de parâmetro em português até a maioria das instalações se atualizar; toda janela lê os dois. No Windows, o terminal do Node pode piscar por um instante quando o link abre.

## Peça direto ao Claude (conector MCP)

A CLI tem um conector MCP. Ligado no Claude Code, o próprio Claude busca no catálogo, mostra os packs, confere o PC e manda o pedido ao agente, que abre o gerenciador com o plano e pede confirmação.

```bash
claude mcp add --scope user specialist-agent -- npx -y specialist-agent mcp
```

As versões depois da 3.2.0 também aceitam `--compact` (descrições e respostas curtas das ferramentas, menos tokens); a 3.2.0, a versão atual no npm, recusa.

Ele também pode ser ligado pelo formato de plugin do Claude Code: o repositório leva um marketplace (`.claude-plugin/marketplace.json`) com o plugin `specialist-agent` (`plugins/specialist-agent`), que liga o mesmo conector.

```text
/plugin marketplace add Howlks/specialist-gerenciador
/plugin install specialist-agent@specialist-agent
```

Para testar direto do código, antes de uma versão: `claude mcp add --scope user specialist-agent -- node /caminho/do/projeto/packages/cli/src/main.ts mcp`.

## Comandos do agente

| Comando | O que faz |
|---|---|
| `specialist-agent open [itens]` | liga o agente, se precisar, e abre o gerenciador (com itens, abre o plano deles) |
| `specialist-agent agent status` | mostra se está rodando, a versão e onde fica o log |
| `specialist-agent agent start [--background]` | liga o agente no terminal ou em segundo plano |
| `specialist-agent agent stop` | desliga o agente |
| `specialist-agent agent setup` | cria de novo os atalhos, o início automático e os links `specialist-agent://` (`--no-autostart`, `--no-desktop`, `--no-protocol`) |
| `specialist-agent rollback <id>` | mostra a versão de antes da última atualização, pergunta e volta para ela |
| `specialist-agent list` | o que cada IA tem instalado, a versão e o que tem atualização |
| `specialist-agent update [itens]` | mostra o que a versão nova muda, pergunta e atualiza |
| `specialist-agent remove <itens>` | tira itens de qualquer IA e guarda uma cópia; `remove --undo` traz de volta |
| `specialist-agent link <link>` | o que o sistema roda num link `specialist-agent://` do site: confere, liga o agente e abre o plano |
| `specialist-agent agent uninstall [--all-data]` | desinstala |

## Rodar no seu computador

Precisa do Node.js 24 (ou 22.22 e mais novos). Tudo a partir da raiz do projeto:

```bash
npm install
npm run app                 # gera o pacote e abre o gerenciador pelo código, sem instalar nada
npm run app -- --install    # instala de verdade, como o npx faz na primeira vez
npm run app:preview         # a janela num único arquivo HTML, com dados de exemplo
```

Se um agente instalado já estiver rodando, é ele que responde: desligue antes com `specialist-agent agent stop`. Dentro de `apps/manager`:

```bash
npm test               # testes do agente e das telas
npm run typecheck      # confere os tipos
npm run demo           # a janela com dados de exemplo, em http://localhost:5199
```

O código fica em `src/agent` (o agente: servidor local, instalação, varredura, atualização, conta), `src/interface` (as telas em React, separadas por funcionalidade, e o PWA) e `src/shared` (os tipos da API entre as duas partes, em `src/shared/api.ts`). O pacote do npm (`packages/cli`) junta o terminal, o agente e a janela num único arquivo, com `npm run build -w specialist-agent`.

## Lançar versões (automático)

Não há nada a fazer. A cada funcionalidade nova que chega ao branch do produto, a Action **Release**:

1. escolhe o próximo número pelos commits (`feat` vai de 3.1.0 para 3.2.0, `fix` de 3.1.0 para 3.1.1) e roda os testes;
2. instala de verdade pelo comando do site no Windows (com e sem um Node.js no computador, que ela não pode usar), no Mac e no Linux, confere as regras de segurança e desinstala. Se algo falhar, a versão não sai;
3. gera o pacote (`specialist-agent-<versão>.tgz`), grava a versão e o sha256 em `data/config.json` e cria a Release `v3.x.y` com o pacote e o `SHA256SUMS.txt`;
4. publica o mesmo arquivo no npm;
5. publica o site, que passa a mandar as instalações novas, e os agentes já instalados, para a versão nova.

Para forçar uma versão, abra **Actions > Release > Run workflow** e escolha o tipo. Custo zero, porque o repositório é público.

## Apoio e afiliados dentro do gerenciador

O agente lê o `/app.json` do site (gerado pelo build a partir de `data/config.json`) quando liga e a cada 6 horas. De lá vêm:

- **Afiliado de nuvem:** aparece em "Meu PC" e nos detalhes de um programa que não roda no computador, sempre com o aviso de link de afiliado.
- **Apoio:** o link "Apoiar" na barra lateral vai para a página de [apoio](https://specialistagent.com.br/support) do site, com Pix e GitHub Sponsors.

O gerenciador não mostra anúncios nem patrocínio pago. Um campo vazio na config mantém o espaço escondido. Nada muda a ordem, as estrelas ou as sugestões.

## Onde ficam os dados

| Pasta | O que tem |
|---|---|
| `~/.specialist-agent/agent/` | o agente: `start.mjs` (o carregador), `current.json` (versão em uso e a anterior) e `versions/` |
| `~/.specialist-agent/agent.json` | a porta e o código secreto do agente (só o usuário pode ler) |
| `~/.specialist-agent/logs/agent.log` | o log do agente, uma linha JSON por evento, sem código secreto nem dados pessoais |
| `~/.specialist-agent/node/` | o Node.js oficial em que o agente roda (não no Linux com musl, que usa o do computador) |
| `~/.specialist-agent/` | também: ajustes, registro do que foi instalado, estado das atualizações, índice de uso, skills e conectores desligados |
| `~/SpecialistAgent/` | programas e modelos instalados pelo gerenciador (dá para trocar em Ajustes) |
