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

Enquanto o pacote não está no npm, use o caminho do projeto: `claude mcp add --scope user specialist-agent -- node /caminho/do/projeto/cli/main.mjs mcp`.

## Rodar no seu computador

Precisa do Node.js 20 ou mais novo.

```bash
npm run build          # na raiz: gera o catálogo
cd app
npm install            # baixa o Electron (uns 100 MB, só na primeira vez)
npm start              # abre o app
npm test               # testes do app
npm run previa         # gera app/dist-previa/app-previa.html, a janela com dados de exemplo
```

## Gerar os instaladores

Cada sistema gera o próprio instalador. No seu computador:

```bash
cd app
npm run dist:win     # no Windows: dist/Specialist-Agent-Setup-1.0.0.exe
npm run dist:mac     # no Mac: dist/Specialist-Agent-1.0.0-mac.dmg (Intel e Apple Silicon no mesmo arquivo)
npm run dist:linux   # no Linux: dist/Specialist-Agent-1.0.0-x86_64.AppImage
```

Sem ter os três sistemas, use o GitHub (grátis em repositório público):

1. No repositório, abra **Releases → Draft a new release**.
2. Em **Choose a tag**, escreva `app-v1.0.0` (a versão do `app/package.json`) e clique em **Create new tag**. Em **Target**, escolha a branch `v3`.
3. Dê um título, como `Specialist Agent 1.0.0`, e clique em **Publish release**.
4. A Action **App (instaladores)** gera o `.exe`, o `.dmg` e o `.AppImage`, anexa na Release, liga o botão "Baixar o app" do site e publica o site. Leva uns 20 minutos.

Para uma versão nova, suba o número em `app/package.json` e repita com a tag nova (por exemplo `app-v1.0.1`).

Custo: zero, porque o repositório é público e as Actions de repositório público não gastam a cota. (Em repositório privado, o plano grátis dá 2.000 minutos por mês, o Windows conta em dobro e o Mac 10 vezes; uma rodada completa gastaria perto de 100 a 150 minutos.)

## Instaladores sem assinatura (o aviso na primeira vez)

Os instaladores ainda não são assinados. Funciona, mas o sistema avisa na primeira vez:

- **Windows:** aparece "O Windows protegeu o computador". Clique em **Mais informações** e depois em **Executar assim mesmo**.
- **Mac:** aparece que a Apple não conseguiu verificar o app. Clique em **OK**, abra **Ajustes do Sistema → Privacidade e Segurança**, desça até o aviso do Specialist Agent e clique em **Abrir Mesmo Assim**. O app já vem com assinatura local (ad-hoc), que evita o erro de "app danificado" nos Macs com chip Apple.

Para tirar os avisos de vez:

- **Mac:** entrar no Apple Developer Program (US$ 99 por ano), assinar com o certificado Developer ID e notarizar. No `app/package.json`, troque `"identity": "-"` pelo nome do certificado e ligue `hardenedRuntime`.
- **Windows (grátis):** inscrever o projeto na SignPath Foundation (signpath.org), que assina de graça projetos de código aberto. Depois de aprovado, a assinatura entra na Action **App (instaladores)**. As opções pagas são o serviço de assinatura da Microsoft na nuvem ou um certificado de uma autoridade certificadora. A reputação no SmartScreen cresce com os downloads.

## Publicar os downloads

A Release faz isso sozinha (item acima). Para ligar à mão, por exemplo com arquivos de outro lugar:

1. Ponha os instaladores num lugar público.
2. Preencha os links em `data/config.json` (ou rode `node scripts/ligar-downloads.mjs app-v1.0.0`, que preenche com os links da Release):
   ```json
   "app": { "versao": "1.0.0", "downloads": { "win": "https://...exe", "mac": "https://...dmg", "linux": "https://...AppImage" } }
   ```
3. Rode `npm run build`. O site passa a mostrar "Baixar o app" com o sistema certo, e o `site/app.json` avisa o app de que saiu versão nova.
4. Os arquivos `latest.yml`, `latest-mac.yml` e `latest-linux.yml` gerados junto servem para a atualização automática do app no futuro (já configurada para `https://specialistagent.com.br/downloads/`).

## Anúncios e renda dentro do app

O app lê `site/app.json` (gerado pelo build a partir do `data/config.json`) uma vez por dia. Dali vêm:

- **Patrocínio:** o espaço "Patrocinado" na barra lateral, com data de término.
- **Afiliado de nuvem:** aparece em "Meu PC" e no detalhe de um programa que não roda no computador, sempre com o aviso de afiliado.
- **Pro e apoio:** o card do Pro na tela de Packs e o botão "Apoiar".

Campo vazio no config deixa o espaço escondido. Nada muda a ordem, as estrelas ou as sugestões.

## Onde ficam os dados

| Pasta | O que tem |
|---|---|
| `~/.specialist-agent/` | ajustes do app, registro do que ele instalou, situação das atualizações, índice de uso, skills e conectores desativados |
| `~/SpecialistAgent/` | programas e modelos instalados pelo app (dá para trocar em Ajustes) |
