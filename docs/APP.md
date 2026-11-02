# App Specialist Agent (Windows, Mac e Linux)

O app é um gerenciador de pacotes de IA, no estilo dos gerenciadores de mods de jogos. Ele mostra tudo o que está instalado no Claude Code e no computador, avisa o que tem atualização, o que foi descontinuado e o que está parado, e deixa ativar, desativar, atualizar e remover com um clique.

## O que ele faz

| Tela | O que tem |
|---|---|
| Instalados | Plugins, mods, skills, conectores MCP e programas, com versão, situação e usos em 30 dias. Chave para ativar e desativar, atualizar, abrir a pasta e remover. |
| Na web | Gera o arquivo de cada skill instalada para enviar ao Claude.ai, guarda a lista do que foi levado e gera de novo depois de uma atualização. |
| Descobrir | O catálogo inteiro, com filtro por categoria, tipo e "roda no meu PC". |
| Packs | Os packs separados por tema (Terminal e mods, Jogos, Design, Vídeo, Programação, IA no PC, Engenharia reversa), com o progresso de cada um e o botão "Instalar o que falta". |
| Uso | Quais skills, plugins, conectores e agentes você mais usa, e o que está ligado sem uso (com o custo em tokens). |
| Fila | Cada instalação, atualização ou mudança com os passos, o log ao vivo, cancelar e os passos que a pessoa precisa fazer. |
| Meu PC | Placa de vídeo, memória, o que roda bem e as ferramentas que já estão no computador. |
| Ajustes | Idioma (automático, português ou inglês), tema, pasta dos programas, verificação automática, ligação com o site e avisos. |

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
- O próprio app: confere a última Release do GitHub ao abrir e a cada 6 horas. No Windows e no Linux (AppImage), baixa a versão nova em segundo plano, só os pedaços que mudaram (pelo `.blockmap` da Release), e mostra **Reiniciar e atualizar**. No Mac, que não tem a assinatura paga da Apple, mostra **Baixar** e abre o `.dmg` do chip do Mac. Instalado pela Microsoft Store, quem atualiza é a loja. Dá para desligar em Ajustes.
- Projeto arquivado no GitHub vira "Descontinuado". Sem mudanças há mais de um ano vira "Parado". Esses dois vêm do catálogo, que o robô atualiza toda semana.

### Uso das skills

O app lê o histórico que o próprio Claude Code guarda no computador (`~/.claude/projects`) e conta as skills, os comandos, os agentes e os conectores usados por dia. Lê só o que é novo desde a última vez e guarda o resumo em `~/.specialist-agent/usage.json`. Nada sai do computador.

## Na web (Claude.ai e Claude Code na web)

O Claude.ai não tem API para outro app instalar, listar ou remover skills, plugins ou conectores na conta da pessoa. Então o caminho é este:

- O app gera um `.zip` por skill (a pasta com o `SKILL.md`, sem `.git` nem `node_modules`) na pasta `~/SpecialistAgent/Para a web`. Para plugin, gera um `.zip` para cada skill de dentro dele.
- A pessoa envia uma vez no Claude.ai, em **Personalizar (Customize) › Skills › +**, com a execução de código ligada. Vale em todos os planos.
- A skill enviada ao Claude.ai também vale nas sessões do Claude Code na web.
- Para tirar, a pessoa remove no Claude.ai e clica em **Tirar da lista** no app. Depois de uma atualização, **Gerar de novo** e enviar o arquivo novo.
- Comandos, agentes e conectores de um plugin não vão por arquivo. Conectores se adicionam no Claude.ai em **Personalizar › Conectores**. No Claude Code na web, o repositório pode trazer as skills em `.claude/skills` e os conectores em `.mcp.json`; plugins declarados no repositório não são instalados sozinhos na nuvem.
- Times (Team e Enterprise) têm mais um caminho: o dono da organização sincroniza um marketplace de plugins do GitHub (repositório privado) e escolhe o que fica disponível ou instalado para todos.

A lista do que foi levado fica em `~/.specialist-agent/web.json`.

## Ligação com o site

Com o app aberto, o site pode marcar o que você já tem e mandar pedidos de instalação para o app.

- O app abre um servidor pequeno em `127.0.0.1`, porta 47821 (ou 47822 a 47824 se estiver ocupada).
- Só responde ao site oficial (`specialistagent.com.br`) e ao site rodando no seu computador (`localhost:4321`). Qualquer outro site recebe "proibido".
- Rotas: `GET /v1/ping`, `GET /v1/state` (o que está instalado e a situação) e `POST /v1/plan` (pedido de instalação). O pedido só abre a tela de confirmação: nada é instalado sem a pessoa clicar.
- Também funciona por link: `specialist-agent://install?ids=superpowers,context7` ou `specialist-agent://setup/SA-...`.
- Dá para desligar em Ajustes.

## Pedir direto ao Claude (conector MCP)

O CLI tem um conector MCP. Ligado no Claude Code, o próprio Claude busca no catálogo, mostra os packs, confere o PC e manda o pedido para o app, que mostra o plano e pede confirmação.

```bash
claude mcp add --scope user specialist-agent -- npx -y specialist-agent mcp
```

Para testar direto do código, antes de lançar: `claude mcp add --scope user specialist-agent -- node /caminho/do/projeto/packages/cli/src/main.ts mcp`.

## Rodar no seu computador

Precisa do Node.js 24 (ou 22.22 em diante). Tudo a partir da raiz do projeto:

```bash
npm install            # uma vez; baixa o Electron (uns 100 MB)
npm run app            # abre o app
```

Dentro de `apps/desktop`:

```bash
npm run dev            # app com recarga automática enquanto você edita
npm test               # testes do app (processo principal e telas)
npm run typecheck      # confere os tipos
npm run demo           # a janela no navegador com dados de exemplo, em http://localhost:5199
npm run previa         # a mesma janela num HTML só, em dist-previa/app-previa.html
```

O código fica em `src/main` (processo principal: instalar, escanear, atualizar, conta), `src/preload` (a ponte segura) e `src/renderer` (as telas em React, separadas por funcionalidade). A API entre as partes tem os tipos em `src/shared/api.ts`.

## Gerar os instaladores (sozinho, a cada versão)

Não precisa fazer nada. A cada funcionalidade nova que chega na branch do produto, a Action **Lançar versão**:

1. dá o próximo número pelos commits (`feat` sobe para 3.1.0, `fix` para 3.0.1), o mesmo para o app e para o pacote do npm;
2. gera o `.exe` (Windows), um `.dmg` para cada chip do Mac (`mac-arm64` para Apple Silicon e `mac-x64` para Intel) e o `.AppImage` (Linux);
3. cria a Release `v3.x.y` com os instaladores e os `latest*.yml`, que o app instalado usa para se atualizar;
4. publica o pacote no npm e atualiza o botão "Baixar o app" do site;
5. gera o pacote da Microsoft Store (`.msix`) e, com as credenciais do Partner Center, envia para a loja ([LOJA-WINDOWS.md](LOJA-WINDOWS.md)).

Leva uns 25 minutos. Para forçar uma versão, abra **Actions > Lançar versão > Run workflow** e escolha o tipo.

Para gerar no seu computador (cada sistema gera o seu):

```bash
cd apps/desktop
npm run build
npx electron-builder --win     # ou --mac, ou --linux
```

Custo: zero, porque o repositório é público e as Actions de repositório público não gastam a cota.

## Tamanho do instalador

O código do app tem uns 2 MB. O resto é o Electron, que leva junto o Chromium e o Node.js, e é isso que deixa qualquer app Electron (VS Code, Slack, Discord) na faixa de 80 a 120 MB. Para ficar no mínimo:

- só os idiomas do app (português e inglês) entram, em vez dos mais de 50 do Chromium;
- compressão máxima nos instaladores;
- um `.dmg` por chip do Mac, em vez de um com os dois juntos;
- nenhuma dependência vai solta no pacote: o código do app sai num arquivo só, já empacotado.

Depois de instalado, a atualização baixa só o que mudou (normalmente poucos MB), não o instalador inteiro. A primeira atualização depois de instalar à mão ainda vem inteira, porque o app ainda não guardou o mapa da versão instalada.

Descer muito disso só trocando o Electron pelo navegador do próprio sistema (Tauri), o que pede reescrever o processo principal em Rust.

## Instaladores sem assinatura (o aviso na primeira vez)

Os instaladores baixados da Release não são assinados. Funciona, mas o sistema avisa na primeira vez:

- **Windows:** aparece "O Windows protegeu o computador". Clique em **Mais informações** e depois em **Executar assim mesmo**. Pela Microsoft Store não aparece aviso nenhum.
- **Mac:** aparece que a Apple não conseguiu verificar o app. Clique em **OK**, abra **Ajustes do Sistema → Privacidade e Segurança**, desça até o aviso do Specialist Agent e clique em **Abrir Mesmo Assim**. O app já vem com assinatura local (ad-hoc), que evita o erro de "app danificado" nos Macs com chip Apple.

Para tirar os avisos de vez:

- **Mac:** entrar no Apple Developer Program (US$ 99 por ano), assinar com o certificado Developer ID e notarizar. No `apps/desktop/package.json`, troque `"identity": "-"` pelo nome do certificado e ligue `hardenedRuntime`.
- **Windows (grátis):** publicar na Microsoft Store, que assina o pacote depois da revisão. O passo a passo está em [LOJA-WINDOWS.md](LOJA-WINDOWS.md). Para o `.exe` de fora da loja parar de avisar, precisa de assinatura de código (a SignPath Foundation assina de graça projetos abertos, com aprovação; as outras são pagas) e de reputação no SmartScreen, que cresce com os downloads.

## Publicar os downloads

A Action **Lançar versão** faz isso sozinha. Para ligar à mão, por exemplo com arquivos de outro lugar, preencha os links em `data/config.json` (ou rode `node scripts/ligar-downloads.mjs v3.0.0`, que preenche com os links da Release) e publique o site:

```json
"app": { "versao": "3.1.0", "downloads": { "win": "https://...exe", "mac": "https://...mac-arm64.dmg", "macIntel": "https://...mac-x64.dmg", "linux": "https://...AppImage" }, "loja": { "windows": "9N..." } }
```

O site passa a mostrar "Baixar o app" com o sistema certo (no Mac, o `.dmg` do chip; no Windows, a Microsoft Store quando `loja.windows` tem o ID), e o `/app.json` do site leva a versão para quem usa `npx specialist-agent app`.

## Anúncios e renda dentro do app

O app lê o `/app.json` do site (gerado pelo build a partir do `data/config.json`) uma vez por dia. Dali vêm:

- **Patrocínio:** o espaço "Patrocinado" na barra lateral, com data de término.
- **Afiliado de nuvem:** aparece em "Meu PC" e no detalhe de um programa que não roda no computador, sempre com o aviso de afiliado.
- **Pro e apoio:** o card do Pro na tela de Packs e o botão "Apoiar".

Campo vazio no config deixa o espaço escondido. Nada muda a ordem, as estrelas ou as sugestões.

## Onde ficam os dados

| Pasta | O que tem |
|---|---|
| `~/.specialist-agent/` | ajustes do app, registro do que ele instalou, situação das atualizações, índice de uso, skills e conectores desativados |
| `~/SpecialistAgent/` | programas e modelos instalados pelo app (dá para trocar em Ajustes) |
