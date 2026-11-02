# Microsoft Store (Windows sem o aviso vermelho)

O aviso "O Windows protegeu o computador" aparece porque o `.exe` não tem assinatura digital de uma autoridade reconhecida e ainda não tem reputação no SmartScreen. Pela Microsoft Store, a própria Microsoft assina o pacote depois da revisão: o app instala sem aviso, como qualquer app da loja, e a loja cuida das atualizações. A conta de desenvolvedor individual é grátis desde setembro de 2025, então continua custo zero.

## O que já está pronto no projeto

| Parte | Onde |
|---|---|
| Pacote da loja (`.msix`) | `npm run loja -w specialist-agent-app`, com o manifesto em `apps/desktop/build/appx-manifest.xml` e os ícones em `apps/desktop/build/appx` |
| Pacote a cada versão | A Action **Lançar versão** gera o `.msix` e guarda nos artefatos da execução (`microsoft-store`). Com as credenciais do passo 6, envia sozinha para a loja. |
| Site, terminal e notas | Com o ID da loja no config, o botão do site vira "Baixar na Microsoft Store", o `npx specialist-agent app` no Windows abre a loja e as notas da Release apontam para ela. O `.exe` continua na Release. |
| Atualização | O app instalado pela loja sabe disso (`process.windowsStore`) e deixa a atualização com a loja. |
| Capturas de tela | `docs/loja`, em 1920×1080, em português (`pt-*.png`) e inglês (`en-*.png`). |

## 1. Criar a conta (grátis)

1. Entre em [storedeveloper.microsoft.com](https://storedeveloper.microsoft.com) com a sua conta Microsoft e escolha a conta **Individual**. Começar pelo Partner Center ou pelo Visual Studio leva ao fluxo antigo.
2. A Microsoft confere a identidade com um documento oficial com foto e uma selfie, tiradas pelo celular.
3. No fim, abre o painel do Partner Center. Se não abrir, espere uns 5 minutos e entre em [aka.ms/submitwindowsapp](https://aka.ms/submitwindowsapp).

## 2. Reservar o nome

**Aplicativos e jogos > Novo produto > Aplicativo MSIX ou PWA**, com o nome `Specialist Agent`.

## 3. Copiar a identidade para o config

Em **Gerenciamento de produto > Identidade do produto**, copie três valores para `data/config.json`, em `app.loja`:

| No Partner Center | No config |
|---|---|
| `Package/Identity/Name` | `identityName` |
| `Package/Identity/Publisher` (começa com `CN=`) | `publisher` |
| `Package/Properties/PublisherDisplayName` | `publisherDisplayName` |

Deixe `windows` vazio por enquanto. Ele é o ID da loja (12 caracteres, começa com 9) e só entra depois da aprovação, senão o site manda as pessoas para uma página que ainda não existe.

Depois rode **Actions > Lançar versão > Run workflow** (tipo `patch`). Na execução, em **Artifacts**, fica o `microsoft-store` com o `Specialist-Agent-X.Y.Z-microsoft-store.msix` dentro de um `.zip`.

## 4. Primeiro envio (à mão, uma vez)

Em **Iniciar envio**:

- **Preços e disponibilidade:** Gratuito, em todos os mercados.
- **Propriedades:** categoria **Ferramentas de desenvolvedor**, site `https://specialistagent.com.br`, política de privacidade `https://specialistagent.com.br/privacidade`.
- **Classificação etária:** responda o questionário. É um app de ferramentas, sem conteúdo adulto, sem conversa entre pessoas e sem compras.
- **Pacotes:** envie o `.msix` do passo 3.
- **Listagens da loja:** Português (Brasil) e English, com os textos abaixo e as capturas de `docs/loja`.
- **Opções de envio > Capacidades restritas:** cole a justificativa abaixo. Ela vai em inglês, que é o que a equipe de certificação lê.

A revisão leva de algumas horas a 3 dias úteis.

## 5. Depois da aprovação

Copie o ID da loja para `app.loja.windows` e rode **Lançar versão** de novo. A partir daí o site, o terminal e as notas da versão mandam o Windows para a loja.

## 6. Envio automático a cada versão (opcional)

Sem isto, cada versão nova vai para a loja à mão: novo envio, **Pacotes**, troca o `.msix`. Para a Action enviar sozinha:

1. No Partner Center, associe um locatário do Microsoft Entra à conta (dá para criar um novo ali mesmo).
2. No [Entra](https://entra.microsoft.com), registre um aplicativo e crie um segredo para ele.
3. No Partner Center, em **Configurações da conta > Gerenciamento de usuários > Aplicativos do Microsoft Entra**, adicione esse aplicativo com a função **Gerente**.
4. No GitHub, em **Settings > Secrets and variables > Actions**, crie `PARTNER_CENTER_TENANT_ID`, `PARTNER_CENTER_SELLER_ID`, `PARTNER_CENTER_CLIENT_ID` e `PARTNER_CENTER_CLIENT_SECRET`.

O job **microsoft-store** da Action usa a ferramenta oficial `msstore` e só roda com o ID da loja, a identidade e as credenciais preenchidos. Cada envio ainda passa pela revisão da loja.

## Textos para a listagem

**Descrição (português)**

> O Specialist Agent é o gerenciador de pacotes de IA do Claude Code. Ele mostra tudo o que está instalado (plugins, mods, skills, conectores MCP e programas), avisa o que tem atualização, o que foi descontinuado e o que está parado, e deixa ativar, desativar, atualizar e remover com um clique.
>
> Mais de 140 projetos do GitHub, com verificação de segurança toda semana, e 30 packs prontos por tema: terminal e mods, jogos, design, vídeo, programação, IA no PC e engenharia reversa. A tela Meu PC lê a placa de vídeo e a memória e mostra o que roda bem no seu computador. Cada instalação aparece passo a passo, com o log, e nada é instalado sem você confirmar.
>
> Entrar com Google é opcional e leva as suas escolhas entre o site e o app, guardadas no seu próprio Google Drive. Grátis e de código aberto.

**Description (English)**

> Specialist Agent is the AI package manager for Claude Code. It shows everything you have installed (plugins, mods, skills, MCP connectors and programs), tells you what has an update, what was discontinued and what went stale, and lets you enable, disable, update and remove it all with one click.
>
> Over 140 GitHub projects, security-checked every week, and 30 ready-made packs by theme: terminal and mods, games, design, video, coding, local AI and reverse engineering. The My PC screen reads your graphics card and memory and shows what runs well on your computer. Every install shows its steps and log, and nothing is installed until you confirm.
>
> Sign in with Google is optional and carries your choices between the website and the app, stored in your own Google Drive. Free and open source.

**Termos de busca:** `claude code`, `mcp`, `skills`, `plugins`, `ai tools`, `package manager`, `developer tools`

**Justificativa das capacidades restritas**

> Specialist Agent is a desktop package manager for AI developer tools (Claude Code plugins, skills, MCP servers and command-line programs).
>
> runFullTrust: it is a desktop (Electron) app that runs the user's own command-line tools (git, npm, uv and claude) to install and update these items, and only after the user confirms each action.
>
> unvirtualizedResources: what it installs or changes (for example %USERPROFILE%\.claude, %APPDATA%\npm and %USERPROFILE%\SpecialistAgent) must be visible to the user's terminal and to Claude Code, which run outside the package. If writes to AppData were virtualized, the installed tools would be hidden from those programs and the app would not do its job.

## Como o pacote funciona

- `runFullTrust` é o padrão de app de desktop na loja.
- `unvirtualizedResources`, com a virtualização de arquivos e do registro desligada no manifesto, deixa o que o app instala (npm, uv, git, Claude Code, `~/.claude`) visível para o resto do computador. Sem isso o Windows guardaria esses arquivos numa pasta privada do pacote.
- A loja exige o número da versão com 4 partes; o electron-builder transforma `3.1.0` em `3.1.0.0`.
- O pacote vai sem assinatura nossa ("Windows Store only build"): a loja assina depois da revisão.

## E o Mac?

O aviso do Mac só sai com o Apple Developer Program (US$ 99 por ano), assinando com o certificado Developer ID e notarizando. A Mac App Store também exige o programa pago. Sem ele, a pessoa abre uma vez em **Ajustes do Sistema > Privacidade e Segurança > Abrir Mesmo Assim**, como explicam o site e as notas da versão.
