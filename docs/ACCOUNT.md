# Conta e sincronização (Entrar com Google)

Com a conta ligada, o que a pessoa escolhe no site aparece no gerenciador do computador, e o que o gerenciador instalou aparece no site. Tudo fica num arquivo na **pasta oculta do app no Google Drive da própria pessoa** (`appDataFolder`). Não existe servidor do Specialist Agent no meio, não existe banco de dados nosso e não há custo.

## O que fica salvo

Um arquivo `specialist-agent.json` com:

- os itens do Meu setup (e os que saíram, para a remoção valer nos outros aparelhos);
- cada computador com o gerenciador: nome, sistema, versão do gerenciador, um resumo da placa de vídeo e da memória, e a lista do que está instalado e ligado;
- as skills preparadas para o Claude.ai na tela "Na web";
- o idioma.

Nada de senha, conversa, arquivo pessoal ou histórico de navegação. O escopo `drive.appdata` só enxerga a pasta do próprio app: o Specialist Agent não consegue ver nenhum outro arquivo do Drive. A pessoa apaga tudo pelo botão **Apagar meus dados do Drive** (site ou gerenciador) ou em drive.google.com, Configurações, Gerenciar apps.

## Ligar o login (uma vez, uns 10 minutos, grátis)

Enquanto os campos abaixo estiverem vazios, o botão de entrar não aparece no site nem no gerenciador.

1. Abra [console.cloud.google.com](https://console.cloud.google.com) com a sua conta Google e crie um projeto chamado **Specialist Agent**.
2. Em **APIs e serviços > Biblioteca**, procure **Google Drive API** e clique em **Ativar**.
3. Em **Google Auth Platform > Branding** (tela de consentimento OAuth), preencha:
   - nome do app: Specialist Agent; e-mail de suporte: o seu;
   - página inicial: `https://specialistagent.com.br`; política de privacidade: `https://specialistagent.com.br/privacidade.html`; termos: `https://specialistagent.com.br/termos.html`;
   - domínio autorizado: `specialistagent.com.br`.
4. Em **Público (Audience)**, escolha **Externo** e depois **Publicar app** (sai do modo de teste). Como o app só pede escopos não sensíveis, o Google não exige a verificação do app.
5. Em **Acesso a dados (Data access)**, adicione os escopos `openid`, `.../auth/userinfo.email`, `.../auth/userinfo.profile` e `.../auth/drive.appdata`. Não adicione outros.
6. Em **Clientes**, crie dois:
   - **Aplicativo da Web** (o site): em **Origens JavaScript autorizadas**, ponha `https://specialistagent.com.br` e, para testar no seu computador, `http://localhost:4321`. Não precisa de URI de redirecionamento. Copie o **ID do cliente** para `data/config.json`, campo `conta.googleClientIdWeb`.
   - **App para computador** (o gerenciador): copie o **ID do cliente** para `conta.googleClientIdDesktop`. A **chave secreta do cliente** não vai para o repositório: crie o segredo `SA_GOOGLE_DESKTOP_SECRET` em GitHub, Settings, Secrets and variables, Actions, e cole lá. A Action **Lançar versão** coloca a chave dentro do pacote na hora de gerar (para app instalado, o Google não trata essa chave como segredo de verdade; a proteção é o PKCE).
7. Faça o commit do `data/config.json`. O site publica sozinho com o botão de entrar, e a próxima versão do gerenciador já sai com o login.

### Opcional: nome e logo na tela do Google

Sem a verificação de marca, a tela do Google mostra o domínio em vez do nome e do logo. Para mostrar o nome e o logo, peça a verificação de marca em **Branding** (grátis): o Google pede para provar que o domínio é seu pelo [Google Search Console](https://search.google.com/search-console), com um registro TXT no Registro.br.

## Como funciona por dentro

| Onde | Como entra | Quanto tempo dura |
|---|---|---|
| Site | Google Identity Services (janela do Google, modelo de token, sem servidor). | O token vale cerca de 1 hora. Depois, um clique em **Sincronizar** pede outro; se a pessoa já autorizou, a janela abre e fecha sozinha. |
| Gerenciador | Navegador padrão do sistema, volta para `http://127.0.0.1:<porta>` com PKCE (o jeito recomendado pelo Google para apps instalados). | Até a pessoa sair. O token de renovação fica em `~/.specialist-agent/conta/`, num arquivo que só o usuário lê (permissão 600), como fazem o `gh` e o `gcloud`. |

A junção dos dados é feita item a item: o que mudou por último vence, então site e gerenciador podem salvar em qualquer ordem e em qualquer aparelho. O código está em `packages/sync` (com testes) e é o mesmo no site e no gerenciador.
