# Gerenciador Specialist Agent (Windows, Mac e Linux)

O gerenciador é um gerenciador de pacotes de IA, no estilo dos gerenciadores de mods de jogos. Ele mostra tudo o que está instalado no Claude Code e no computador, avisa o que tem atualização, o que foi descontinuado e o que está parado, e deixa ativar, desativar, atualizar e remover com um clique.

Ele tem duas partes:

- **o agente local**, um programa pequeno em Node.js que fica na pasta do usuário e é quem instala, atualiza e remove as coisas no computador. Escuta só no endereço local `127.0.0.1`, porta 47821;
- **a janela**, feita em React, que o agente serve para o navegador. Abre numa janela própria do Chrome, do Edge ou do Brave (ou no navegador padrão) e, no Chrome e no Edge, dá para instalar como app.

Não tem loja, conta de desenvolvedor, instalador assinado nem administrador no caminho, e por isso não aparece aviso de segurança na instalação.

## Como instalar

| Onde | Comando |
|---|---|
| Windows (PowerShell) | `irm https://specialistagent.com.br/instalar.ps1 \| iex` |
| Mac e Linux (Terminal) | `curl -fsSL https://specialistagent.com.br/instalar.sh \| sh` |
| Quem já tem Node.js 20 ou mais novo | `npx specialist-agent abrir` |

O site mostra o comando certo para o sistema de quem visita. O instalador (o código está em `apps/web/public`):

1. usa o Node.js do computador, se for 20 ou mais novo e não estiver numa pasta de gerenciador de versões (nvm, fnm, volta, asdf), que muda de lugar. Senão, baixa o Node.js oficial de `nodejs.org/dist/latest-v24.x`, confere pelo `SHASUMS256.txt` e guarda em `~/.specialist-agent/node`, só para o agente;
2. lê o `/app.json` do site (versão, endereço do pacote e sha256), baixa o pacote das Releases do GitHub (só aceita endereço deste repositório) e confere o sha256. São duas origens diferentes: quem mexesse num lado só não passaria;
3. guarda o pacote em `~/.specialist-agent/agente/versoes/<versão>` e roda `specialist-agent agente configurar`, que cria o atalho, o início automático e o comando no terminal;
4. liga o agente e abre a janela.

| | Windows | Mac | Linux |
|---|---|---|---|
| Atalho | menu Iniciar e área de trabalho | `~/Applications/Specialist Agent.app` (aparece no Launchpad) | menu de aplicativos |
| Liga ao entrar no computador | pasta Inicializar | LaunchAgent `br.com.specialistagent.agente` | `~/.config/autostart` |
| Comando `specialist-agent` no terminal | `~\.specialist-agent\bin`, posto no PATH do usuário | `~/.local/bin` | `~/.local/bin` |
| Desinstalar | **Configurações > Aplicativos** ou `specialist-agent agente remover` | `specialist-agent agente remover` | `specialist-agent agente remover` |

O `remover` tira o agente, os atalhos e o início automático. Com `--tudo`, apaga também os ajustes e o registro. As skills, os plugins e os programas que o gerenciador instalou continuam onde estão.

## Segurança

Qualquer programa que instala coisas precisa de cuidado. O agente segue estas regras, e a Action **Testar a instalação** confere cada uma depois de instalar de verdade no Windows, no Mac e no Linux:

- **Só no computador.** O servidor escuta em `127.0.0.1`, não na rede. Pedido com outro `Host` (o truque do DNS rebinding) recebe 421, e pedido feito por outro site (cabeçalhos `Origin` e `Sec-Fetch-Site`) recebe 403.
- **Código secreto.** A instalação cria um código de 256 bits em `~/.specialist-agent/agente.json`, que só o usuário lê (permissão 600 no Mac e no Linux). Sem ele, a API responde 401. A janela entra com um código de uso único que vale 2 minutos e vira um cookie `HttpOnly` e `SameSite=Strict`, derivado do código secreto (o cookie não serve no lugar dele): o código secreto nunca aparece num endereço nem na lista de processos. O terminal só manda o código ao processo que o `agente.json` nomeia (pid), e, com a porta 47821 ocupada, o agente sobe numa das 9 seguintes e grava a porta.
- **Toda mudança confirmada na janela.** Instalar, atualizar, ligar, desligar, remover, voltar versão, aceitar o comando de um marketplace e reiniciar na versão nova só rodam com a chave da janela, que chega uma vez no `#` da URL de entrada e vai no cabeçalho `X-SA-Janela` (fica na memória e no armazenamento deste endereço, nunca num cookie). Sem ela, o pedido vira um plano pendente que a janela mostra para a pessoa confirmar, e a chamada responde 403. Só o terminal (o código secreto) abre janela nova ou desliga o agente.
- **Janela fechada.** Política de conteúdo (CSP) rígida, `frame-ancestors 'none'` e `X-Frame-Options: DENY` (não abre dentro de outro site), além de `Cross-Origin-Opener-Policy` e `Cross-Origin-Resource-Policy`.
- **Só o que está no catálogo.** A janela pede "instalar este item do catálogo", nunca um comando solto, e cada argumento é conferido antes de usar. Os pedidos que chegam de fora (link `specialist-agent://` do site, conector MCP) só abrem o plano ou a confirmação: nada é instalado, removido ou desligado sem a pessoa confirmar na janela.
- **Sem administrador.** O agente roda como o usuário, na pasta do usuário.
- **Pacote conferido.** Instalação e atualização baixam só das Releases deste repositório e conferem o sha256 publicado pelo site. A Release também traz o `SHA256SUMS.txt`, e o npm recebe o mesmo arquivo.

## Telas

| Tela | O que tem |
|---|---|
| Instalados | Plugins, mods, skills, conectores MCP e programas, com versão, situação e usos em 30 dias. Chave para ativar e desativar, atualizar, abrir a pasta e remover. |
| Na web | Gera o arquivo de cada skill instalada para enviar ao Claude.ai, guarda a lista do que foi levado e gera de novo depois de uma atualização. |
| Descobrir | O catálogo inteiro, com filtro por categoria, tipo e "roda no meu PC". |
| Packs | Os packs separados por tema (Terminal e mods, Jogos, Design, Vídeo, Programação, IA no PC, Engenharia reversa), com o progresso de cada um e o botão "Instalar o que falta". |
| Uso | Quais skills, plugins, conectores e agentes você mais usa, e o que está ligado sem uso (com o custo em tokens). |
| Fila | Cada instalação, atualização ou mudança com os passos, o log ao vivo, cancelar, os passos que a pessoa precisa fazer e as novidades de cada atualização. |
| Meu PC | Placa de vídeo, memória, o que roda bem e as ferramentas que já estão no computador. |
| Ajustes | Idioma (automático, português ou inglês), tema, pasta dos programas, verificação automática, avisos, atualizar sozinho e como desinstalar. |

Sem o agente no ar (computador recém-ligado, agente parado), a janela instalada como app mostra como ligar de novo, em vez de uma página de erro.

### Como cada coisa é ativada e desativada

| Tipo | Desativar | Ativar | Remover |
|---|---|---|---|
| Plugin e mod | `claude plugin disable` | `claude plugin enable` | `claude plugin uninstall` |
| Skill em `~/.claude/skills` | a pasta vai para `~/.specialist-agent/disabled/skills` | a pasta volta | a pasta vai para a lixeira |
| Conector MCP | a configuração é guardada em `~/.specialist-agent/disabled/mcp.json` e sai do Claude Code | `claude mcp add-json` com a mesma configuração | `claude mcp remove` |
| Pasta em `~/SpecialistAgent` | (não tem) | (não tem) | a pasta vai para a lixeira |

### Como ele sabe se tem atualização

- Plugins e mods: atualiza os marketplaces (`claude plugin marketplace update`) e compara a versão instalada com a do marketplace. Sem versão, compara o commit.
- Skills e pastas que vieram do GitHub: compara o commit local com o do GitHub (`git ls-remote`).
- Programas instalados pelo npm: `npm outdated -g`.
- Projeto arquivado no GitHub vira "Descontinuado". Sem mudanças há mais de um ano vira "Parado". Esses dois vêm do catálogo, que o robô atualiza toda semana.

### Voltar versão, ignorar versão e novidades

- **Voltar versão.** Antes de cada atualização, o agente guarda a versão em uso de cada item em `~/.specialist-agent/versoes-anteriores.json` (até 5 por item): o commit do git (skills e pastas), a versão do npm, as versões do pip dos pacotes do item e a versão do plugin ou do programa, junto com o código `SA-` do plano. O botão **Voltar versão** (na gaveta do item) e o comando `specialist-agent voltar <id>` mostram para qual versão vai; a volta só roda depois da confirmação na janela. Skills e pastas voltam com `git reset --keep <commit>` (recusa se houver mudança local, nada é apagado), programas do npm com `npm install -g pacote@versão`, pacotes do pip com as versões guardadas. Plugins e programas do sistema não têm como fixar versão: o gerenciador abre a página da versão no GitHub para você baixar.
- **Ignorar uma versão.** Na gaveta de um item com atualização, **Ignorar a versão X** esconde o aviso até sair uma versão diferente de X. **Voltar a avisar** desfaz.
- **Novidades.** Na gaveta e em cada atualização da **Fila**, **Novidades da versão** busca as notas da Release no GitHub (tag `v<versão>`, depois `<versão>`) só quando você abre. Para quem atualiza por commit, aparece o link de comparação (`/compare/<antes>...<depois>`). As notas aparecem como texto puro.

### A atualização do próprio agente

O agente lê o `/app.json` do site 30 segundos depois de ligar e a cada 6 horas. Com versão nova, baixa o pacote da Release, confere o sha256 e guarda ao lado da versão em uso. Com **Atualizar sozinho** ligado (o padrão), a troca acontece assim que ninguém estiver usando: sem janela aberta e sem nada na fila. Com a janela aberta, aparece **Reiniciar e atualizar**. A janela recarrega sozinha na versão nova.

A versão anterior fica guardada. Se a nova nem abrir, o carregador (`~/.specialist-agent/agente/iniciar.mjs`) volta para a anterior. Rodando sem instalar (pelo código, ou pelo `npx` com `SA_SEM_INSTALAR`), a janela só avisa e mostra como atualizar.

### Uso das skills

O gerenciador lê o histórico que o próprio Claude Code guarda no computador (`~/.claude/projects`) e conta as skills, os comandos, os agentes e os conectores usados por dia. Lê só o que é novo desde a última vez e guarda o resumo em `~/.specialist-agent/usage.json`. Nada sai do computador.

## Na web (Claude.ai e Claude Code na web)

O Claude.ai não tem API para outro app instalar, listar ou remover skills, plugins ou conectores na conta da pessoa. Então o caminho é este:

- O gerenciador gera um `.zip` por skill (a pasta com o `SKILL.md`, sem `.git` nem `node_modules`) na pasta `~/SpecialistAgent/Para a web`. Para plugin, gera um `.zip` para cada skill de dentro dele.
- A pessoa envia uma vez no Claude.ai, em **Personalizar (Customize) › Skills › +**, com a execução de código ligada. Vale em todos os planos.
- A skill enviada ao Claude.ai também vale nas sessões do Claude Code na web.
- Para tirar, a pessoa remove no Claude.ai e clica em **Tirar da lista** no gerenciador. Depois de uma atualização, **Gerar de novo** e enviar o arquivo novo.
- Comandos, agentes e conectores de um plugin não vão por arquivo. Conectores se adicionam no Claude.ai em **Personalizar › Conectores**. No Claude Code na web, o repositório pode trazer as skills em `.claude/skills` e os conectores em `.mcp.json`; plugins declarados no repositório não são instalados sozinhos na nuvem.
- Times (Team e Enterprise) têm mais um caminho: o dono da organização sincroniza um marketplace de plugins do GitHub (repositório privado) e escolhe o que fica disponível ou instalado para todos.

A lista do que foi levado fica em `~/.specialist-agent/web.json`.

## Links do site

O site nunca conversa com o agente. Os botões **Instalar com um clique** e **Remover** abrem um link `specialist-agent://`, que o sistema entrega ao agente:

| Link | O que abre no gerenciador |
|---|---|
| `specialist-agent://instalar?ids=superpowers,context7` | o plano de instalação |
| `specialist-agent://instalar?ids=combo%3Aia-local` | o plano do pack inteiro |
| `specialist-agent://instalar?ids=SA-...` | o plano de um setup grande montado no site |
| `specialist-agent://remover?ids=ollama` | a confirmação de remover |
| `specialist-agent://desligar?ids=context7` | a confirmação de desligar |

- **Só para o usuário.** O `agente configurar` (que os instaladores chamam) registra o link na conta da pessoa: `HKCU\Software\Classes\specialist-agent` no Windows, um app pequeno com `CFBundleURLTypes` dentro de `~/.specialist-agent/agente` no Mac (feito com o `osacompile` do próprio sistema) e `~/.local/share/applications/specialist-agent-link.desktop` com `x-scheme-handler/specialist-agent` no Linux. Nada vai para o computador todo. Para não registrar: `specialist-agent agente configurar --sem-protocolo`. O `agente remover` tira o registro.
- **Lista permitida.** O comando `specialist-agent link <link>` só aceita as três ações, o parâmetro `ids` e alvos que existem no catálogo (`id`, `combo:<id>` ou código `SA-`). Qualquer sobra (outro parâmetro, usuário, porta, `#`, argumento a mais ou opção) recusa o link inteiro.
- **Sempre com confirmação.** O link liga o agente, se ele estiver parado, e abre a janela no plano ou na confirmação. Nada é instalado, removido ou desligado antes do clique da pessoa.
- **Sem o link.** Se a página não perder o foco logo depois do clique (agente antigo ou não instalado), o site mostra o caminho de sempre: `http://127.0.0.1:47821/?instalar=...` (ou `?codigo=SA-...`, `?remover=...`, `?desligar=...`) e como instalar. No Windows, o terminal do Node pode piscar por um instante ao abrir o link.

## Pedir direto ao Claude (conector MCP)

O CLI tem um conector MCP. Ligado no Claude Code, o próprio Claude busca no catálogo, mostra os packs, confere o PC e manda o pedido para o agente, que abre o gerenciador com o plano e pede confirmação.

```bash
claude mcp add --scope user specialist-agent -- npx -y specialist-agent mcp
```

Também dá para ligar pelo formato de plugins do Claude Code: o repositório traz um marketplace (`.claude-plugin/marketplace.json`) com o plugin `specialist-agent` (`plugins/specialist-agent`), que liga o mesmo conector.

```text
/plugin marketplace add Howlks/specialist-gerenciador
/plugin install specialist-agent@specialist-agent
```

Para testar direto do código, antes de lançar: `claude mcp add --scope user specialist-agent -- node /caminho/do/projeto/packages/cli/src/main.ts mcp`.

## Comandos do agente

| Comando | O que faz |
|---|---|
| `specialist-agent abrir [itens]` | liga o agente, se precisar, e abre o gerenciador (com itens, já abre o plano deles) |
| `specialist-agent agente status` | mostra se está no ar, a versão e onde fica o registro |
| `specialist-agent agente iniciar [--fundo]` | liga o agente no terminal ou em segundo plano |
| `specialist-agent agente parar` | desliga o agente |
| `specialist-agent agente configurar` | cria de novo os atalhos, o início automático e os links `specialist-agent://` (`--sem-inicio`, `--sem-atalho`, `--sem-protocolo`) |
| `specialist-agent voltar <id>` | mostra a versão de antes da última atualização e abre o gerenciador para confirmar a volta |
| `specialist-agent link <link>` | o que o sistema roda num link `specialist-agent://` do site: confere, liga o agente e abre o plano |
| `specialist-agent agente remover [--tudo]` | desinstala |

## Rodar no seu computador

Precisa do Node.js 24 (ou 22.22 em diante). Tudo a partir da raiz do projeto:

```bash
npm install
npm run app                 # gera o pacote e abre o gerenciador do código, sem instalar nada
npm run app -- --instalar   # instala de verdade, como o npx faz na primeira vez
npm run app:previa          # a janela num HTML só, com dados de exemplo
```

Se um agente instalado já estiver no ar, é ele que atende: desligue antes com `specialist-agent agente parar`. Dentro de `apps/gerenciador`:

```bash
npm test               # testes do agente e das telas
npm run typecheck      # confere os tipos
npm run demo           # a janela com dados de exemplo, em http://localhost:5199
```

O código fica em `src/agente` (o agente: servidor local, instalar, escanear, atualizar, conta), `src/interface` (as telas em React, separadas por funcionalidade, e o PWA) e `src/shared` (os tipos da API entre as duas partes, em `src/shared/api.ts`). O pacote do npm (`packages/cli`) junta o terminal, o agente e a janela num arquivo só, com `npm run build -w specialist-agent`.

## Lançar versões (sozinho)

Não precisa fazer nada. A cada funcionalidade nova que chega na branch do produto, a Action **Lançar versão**:

1. dá o próximo número pelos commits (`feat` sobe de 3.1.0 para 3.2.0, `fix` de 3.1.0 para 3.1.1) e roda os testes;
2. instala de verdade pelo comando do site no Windows (com e sem Node.js), no Mac e no Linux, confere as regras de segurança e desinstala. Se algo falhar, a versão não sai;
3. gera o pacote (`specialist-agent-<versão>.tgz`), grava a versão e o sha256 no `data/config.json` e cria a Release `v3.x.y` com o pacote e o `SHA256SUMS.txt`;
4. publica o mesmo arquivo no npm;
5. publica o site, que passa a mandar quem instala, e os agentes já instalados, para a versão nova.

Para forçar uma versão, abra **Actions > Lançar versão > Run workflow** e escolha o tipo. Custo zero, porque o repositório é público.

## Apoio e afiliados dentro do gerenciador

O agente lê o `/app.json` do site (gerado pelo build a partir do `data/config.json`) ao ligar e uma vez por dia. Dali vêm:

- **Afiliado de nuvem:** aparece em "Meu PC" e no detalhe de um programa que não roda no computador, sempre com o aviso de link de afiliado.
- **Apoio:** o link "Apoiar" na barra lateral leva para a página [Apoie](https://specialistagent.com.br/apoie) do site, com o Pix e o GitHub Sponsors.

O gerenciador não mostra anúncios nem patrocínio pago. Campo vazio no config deixa o espaço escondido. Nada muda a ordem, as estrelas ou as sugestões.

## Onde ficam os dados

| Pasta | O que tem |
|---|---|
| `~/.specialist-agent/agente/` | o agente: `iniciar.mjs` (o carregador), `atual.json` (versão em uso e a anterior) e `versoes/` |
| `~/.specialist-agent/agente.json` | porta e código secreto do agente (só o usuário lê) |
| `~/.specialist-agent/logs/agente.log` | o registro do agente, uma linha JSON por acontecimento, sem código secreto nem dado pessoal |
| `~/.specialist-agent/node/` | o Node.js oficial, só quando o computador não tinha um que servisse |
| `~/.specialist-agent/` | também: ajustes, registro do que foi instalado, situação das atualizações, índice de uso, skills e conectores desativados |
| `~/SpecialistAgent/` | programas e modelos instalados pelo gerenciador (dá para trocar em Ajustes) |
