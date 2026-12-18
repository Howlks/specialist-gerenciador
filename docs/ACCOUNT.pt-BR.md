# Conta e sincronização (entrar com Google)

*In English: [ACCOUNT.md](ACCOUNT.md) (a versão de referência).*

Com a conta conectada, o que a pessoa escolhe no site aparece no gerenciador do computador, e o que o gerenciador instalou aparece no site. Tudo fica num arquivo na **pasta oculta do app no Google Drive da própria pessoa** (`appDataFolder`). Não há servidor do Specialist Agent no meio, nem banco de dados nosso, nem custo.

## O que fica salvo

Um arquivo `specialist-agent.json` com:

- os itens do Meu setup (e os que saíram dele, para a remoção valer nos outros aparelhos);
- cada computador com o gerenciador: nome, sistema, versão do gerenciador, um resumo da placa de vídeo e da memória, e a lista do que está instalado e ligado;
- as skills preparadas para o Claude.ai na tela "Na web".

Quando a pessoa clica em **Fazer cópia agora** no gerenciador, a mesma pasta também recebe arquivos `specialist-agent-backup.json`: a biblioteca e os perfis do controlador de contexto, com o nome do computador e a data, sem os valores de `env`, sem arquivos `.env` e sem tokens e chaves nos formatos conhecidos, e com a pasta do usuário trocada por `~`. Ficam as 5 cópias mais novas de cada computador. **Restaurar uma cópia** mostra o plano e pergunta antes de gravar qualquer coisa. A cópia usa o mesmo escopo `drive.appdata`: não há nada a acrescentar no console do Google Cloud. Regras em `docs/specs/manager/drive-backup-and-export.md`.

Nada de senha, conversa, arquivo pessoal ou histórico de navegação. O escopo `drive.appdata` só enxerga a pasta do próprio app: o Specialist Agent não vê nenhum outro arquivo do Drive. A pessoa apaga tudo, as cópias inclusive, com o botão **Apagar meus dados do Drive** (no site ou no gerenciador) ou em drive.google.com, Configurações, Gerenciar apps.

## Sair e tirar o acesso de vez

O site e o gerenciador usam dois clientes do mesmo projeto do Google Cloud. Quando o Google revoga um token, ele tira todos os escopos concedidos ao projeto, para todos os clientes dele ([revogação de token do Google](https://developers.google.com/identity/protocols/oauth2/web-server)): uma revogação feita pelo site também encerraria a sessão do gerenciador em todos os computadores, e vice-versa. Por isso:

- **Sair**, no site ou no gerenciador, só esquece a sessão naquele navegador ou computador. Nada vai para o Google, e os outros aparelhos continuam conectados.
- Desmarcar a caixa do Drive na tela do Google, ou a mesma caixa no compartilhamento pelo Drive (`drive.file`), recusa o login ou o compartilhamento e descarta o token, sem revogá-lo.
- **Apagar meus dados do Drive** é o único botão que revoga. A confirmação dele avisa que também desconecta o app da Conta do Google em todos os computadores.
- Para tirar o acesso do app de vez sem apagar os dados, abra [myaccount.google.com/connections](https://myaccount.google.com/connections) (as conexões com terceiros da Conta do Google), escolha Specialist Agent e remova o acesso. O site diz isso depois de **Sair**.

## Ligar o login (uma vez, uns 10 minutos, de graça)

Feito em 2026-12-03: o projeto, os dois clientes, os dois IDs de cliente em `data/config.json` e o segredo `SA_GOOGLE_DESKTOP_SECRET` já existem, e o app está publicado ("In production"). O site mostra o botão a partir da próxima publicação, e o gerenciador a partir da próxima versão gerada pelo **Release**. Os passos abaixo ficam como registro de como foi configurado. Enquanto os campos estiverem vazios, o botão de login não aparece no site nem no gerenciador.

1. Abra [console.cloud.google.com](https://console.cloud.google.com) com a sua conta Google e crie um projeto chamado **Specialist Agent**.
2. Em **APIs & Services > Library** (APIs e serviços > Biblioteca), procure **Google Drive API** e clique em **Enable** (Ativar).
3. Em **Google Auth Platform > Branding** (tela de consentimento OAuth), preencha:
   - nome do app: Specialist Agent; e-mail de suporte: o seu;
   - página inicial: `https://specialistagent.com.br`; política de privacidade: `https://specialistagent.com.br/pt/privacy`; termos: `https://specialistagent.com.br/pt/terms`;
   - domínio autorizado: `specialistagent.com.br`.
4. Em **Audience** (Público), escolha **External** (Externo) e depois **Publish app** (Publicar app), o que tira o app do modo de teste. Como o app só pede escopos não sensíveis, o Google não exige verificação do app.
5. Em **Data access** (Acesso a dados), adicione os escopos `openid`, `.../auth/userinfo.email`, `.../auth/userinfo.profile` e `.../auth/drive.appdata`. Não adicione outros (enviar um pack pelo Drive acrescenta `.../auth/drive.file`, mais abaixo).
6. Em **Clients** (Clientes), crie dois:
   - **Web application** (o site): em **Authorized JavaScript origins** (Origens JavaScript autorizadas), coloque `https://specialistagent.com.br` e, para testar no seu computador, `http://localhost:4321`. Não precisa de URI de redirecionamento. Copie o **Client ID** para `data/config.json`, campo `account.googleClientIdWeb`.
   - **Desktop app** (o gerenciador): copie o **Client ID** para `account.googleClientIdDesktop`. O **client secret** não vai para o repositório: crie o segredo `SA_GOOGLE_DESKTOP_SECRET` no GitHub, em Settings, Secrets and variables, Actions, e cole ali. A Action **Release** coloca a chave dentro do pacote na hora de gerar a versão (para um app instalado, o Google não trata essa chave como segredo de verdade; a proteção é o PKCE).
7. Faça o commit de `data/config.json`. O site se publica sozinho com o botão de login, e a próxima versão do gerenciador já sai com o login.

## Enviar e abrir um pack pelo Drive

"Salvar no Google Drive" (em Compartilhar, no Meu setup) e "Abrir um pack do Drive" (em `/packs` e `/pack`) ficam escondidos até todos os passos abaixo estarem feitos (`docs/specs/site/drive-share.md` R1). Eles pedem `drive.file` só no clique, com um token guardado só na memória da página.

1. No mesmo projeto do Google Cloud, **APIs & Services > Library**: procure **Google Picker API** e clique em **Enable** (a Drive API já está ligada).
2. **APIs & Services > Credentials > Create credentials > API key** (Credenciais > Criar credenciais > Chave de API). Restrinja a chave: **Application restrictions > Websites** com `https://specialistagent.com.br/*` e `https://docs.google.com/*`; **API restrictions** só com **Google Picker API**. A chave não vai para o repositório: crie com ela a variável do repositório `SA_GOOGLE_PICKER_KEY` (GitHub, Settings, Secrets and variables, Actions, **Variables**). O build do **Publish site** lê a chave dali. É uma chave de navegador: qualquer pessoa pode vê-la na página, então o que a protege é a restrição por site.
3. Copie o **project number** (número do projeto, na página inicial do Google Cloud, **Project info**; só os dígitos) para `data/config.json`, campo `account.googlePickerAppId`.
4. Em **Google Auth Platform > Data access**, adicione o escopo `.../auth/drive.file` (o mesmo passo da exportação para o Drive do controlador de contexto). É um escopo não sensível.
5. Faça o commit de `data/config.json`. A próxima publicação do site mostra os dois botões para quem estiver conectado, e a política de privacidade ganha a linha do `drive.file`.

### Opcional: nome e logo na tela do Google

Sem a verificação da marca, a tela do Google mostra o domínio no lugar do nome e do logo. Para mostrar o nome e o logo, peça a verificação da marca em **Branding** (de graça): o Google pede para você provar que o domínio é seu pelo [Google Search Console](https://search.google.com/search-console), com um registro TXT no DNS do domínio, que fica na Hostinger.

## Como funciona por dentro

| Onde | Como entra | Quanto tempo dura |
|---|---|---|
| Site | Google Identity Services (janela do Google, modelo de token, sem servidor). | O token dura cerca de 1 hora. Enquanto ele dura, o site se mantém em dia sozinho: ao abrir, quando a aba volta, 2 s depois de uma mudança e a cada 2 minutos enquanto a aba está visível; uma checagem que não acha nada novo custa uma listagem. Depois disso, um clique em **Sincronizar** pede outro; se a pessoa já autorizou, a janela abre e fecha sozinha. O site nunca abre a janela do Google sem um clique. |
| Gerenciador | O navegador padrão do sistema, voltando para `http://127.0.0.1:<porta>` com PKCE (o jeito que o Google recomenda para apps instalados). | Até a pessoa sair. O token de atualização fica em `~/.specialist-agent/account/`, num arquivo que só a pessoa pode ler (permissão 600), como fazem o `gh` e o `gcloud`. |

Os dados são juntados item por item: a última mudança vence, então o site e o gerenciador podem salvar em qualquer ordem e em qualquer aparelho. O código fica em `packages/sync` (com testes) e é o mesmo no site e no gerenciador.
