# Cursos e área do aluno

A aba **Cursos** do site mostra cada curso com a ementa (módulos e aulas). Quem está matriculado entra na **área do aluno** com a conta Google, sem senha, e vê as aulas em vídeo e os PDFs. Custo: zero, usando o plano grátis do Supabase, o login do Google (grátis) e o YouTube. Não precisa de serviço de e-mail.

| Peça | Onde fica | Quem vê |
|---|---|---|
| Ementa (títulos, nível, preço, link de compra) | `data/cursos.json` | Todo mundo |
| Vídeo de aula de prévia | `data/cursos.json` (campo `video`, com `previa: true`) | Todo mundo |
| Vídeo das outras aulas e PDFs | Supabase (tabela `aulas` e bucket `cursos`) | Só quem está matriculado |
| Matrículas | Supabase (tabela `matriculas`) | Cada aluno vê só as dele |
| Aulas concluídas | No navegador do aluno | Só o aluno |

Enquanto o Supabase não estiver configurado, o site mostra a área do aluno como "Em breve". Na prévia do Claude o login fica sempre desligado.

## 1. Editar os cursos

Os dois cursos que estão em `data/cursos.json` têm **ementas provisórias**, escritas como ponto de partida. Troque títulos, aulas e textos à vontade antes de abrir as turmas.

| Campo | O que é |
|---|---|
| `id` | Nome curto, sem acento e sem espaço, como `zero-ao-deploy`. Vai no endereço da página e no Supabase. Depois de abrir a turma, não mude. |
| `status` | `em-breve` (mostra "Em breve" e o botão da lista de espera) ou `aberto` (mostra o botão de matrícula) |
| `titulo`, `subtitulo`, `nivel`, `duracao` | Textos da página. `duracao` pode ficar vazio. |
| `preco` | Texto livre, como `R$ 297` ou `12x de R$ 29,70`. Vazio esconde o preço. |
| `checkout` | Link da página de compra (Hotmart, Kiwify...). Precisa começar com `https://`. |
| `certificado` | `true` mostra "Certificado" na página do curso |
| `gratis` | `true` mostra o selo "Grátis" |
| `en` | Os mesmos textos em inglês. Sem eles, o site mostra o português. |
| `modulos` | Lista de módulos, cada um com `titulo`, `en` e `aulas` |
| aula: `previa` | `true` deixa a aula aberta para todo mundo, sem login |
| aula: `video` | Só para aula de prévia: o id ou o link do vídeo no YouTube |

Regras importantes:

- **Nunca** ponha vídeo de aula paga nem PDF no `data/cursos.json`. Esse arquivo vai para o GitHub e para o site. O build descarta esses campos, mas eles continuam no histórico do Git.
- A ordem dos módulos e das aulas no arquivo é a numeração usada no Supabase: o primeiro módulo é o 1, a primeira aula dele é a 1.
- Curso grátis sem login: marque todas as aulas com `previa: true` e ponha o vídeo de cada uma. Os PDFs dele, se houver, continuam na área do aluno.
- Lista de espera: crie um formulário (Google Forms ou Tally, ambos grátis) e ponha o link em `"listaEspera"` no `data/config.json`.

Depois de mudar, rode `npm test`. Ele avisa id repetido, status errado, módulo sem aula e link inválido.

## 2. Criar o projeto grátis no Supabase

1. Entre em https://supabase.com e crie uma conta (pode ser com o GitHub).
2. Clique em **New project**. Dê um nome (por exemplo `specialist-agent-cursos`), crie uma senha forte para o banco e guarde num lugar seguro.
3. Em **Region**, escolha **South America (São Paulo)**. Fica mais rápido para os alunos e os dados ficam no Brasil.
4. Mantenha o plano **Free** e clique em **Create new project**. Leva um ou dois minutos.

## 3. Criar as tabelas, as regras e o bucket

1. No menu da esquerda, abra **SQL Editor** e clique em **New query**.
2. Copie todo o conteúdo de `supabase/cursos.sql`, cole e clique em **Run**.

O script cria a tabela `matriculas`, a tabela `aulas`, o bucket privado `cursos` e as regras de acesso: quem entrou só vê as próprias matrículas, só vê as aulas e os PDFs dos cursos em que está matriculado, e ninguém consegue mudar nada pelo site. Pode rodar de novo quando quiser: nada é apagado.

## 4. Ligar o login com o Google (grátis)

O aluno clica em **Entrar com Google** e pronto: sem senha, sem e-mail de confirmação e sem serviço de e-mail para pagar. A matrícula é ligada ao e-mail da conta Google dele.

1. **Authentication → URL Configuration** no Supabase
   - Em **Site URL**, ponha `https://specialistagent.com.br`.
   - Em **Redirect URLs**, adicione `https://specialistagent.com.br/**` e, para testar no seu computador, `http://localhost:4321/**`.
2. **Criar a chave do Google (grátis).** Entre em https://console.cloud.google.com com a sua conta Google.
   - Crie um projeto (por exemplo `specialist-agent`).
   - Abra **Google Auth Platform** (ou **APIs e serviços → Tela de consentimento OAuth**). Escolha **Externo**, ponha o nome `Specialist Agent`, o seu e-mail de suporte e salve. Em **Data Access**, deixe só `email`, `profile` e `openid`. Com só esses três, o Google não pede verificação.
   - Em **Público-alvo** (ou **Audience**), clique em **Publicar app**. Enquanto ele estiver em "Teste", só os e-mails que você cadastrar como testadores conseguem entrar.
   - Em **Clients** (ou **Credenciais**), crie um **ID do cliente OAuth** do tipo **Aplicativo da Web**. Em **Origens JavaScript autorizadas**, ponha `https://specialistagent.com.br`. Em **URIs de redirecionamento autorizados**, cole o endereço que o Supabase mostra na página do Google (algo como `https://xxxx.supabase.co/auth/v1/callback`).
   - Copie o **ID do cliente** e a **Chave secreta do cliente**.
3. No Supabase, abra **Authentication → Sign In / Providers → Google**, ligue, cole o ID e a chave secreta e salve. A chave secreta fica só no Supabase: nunca ponha no site nem no GitHub.
4. No `data/config.json`, deixe `"login": ["google"]` (já vem assim).

Qualquer pessoa com conta Google pode entrar. Isso não abre nada: sem matrícula, ela só vê a ementa, como qualquer visitante.

### Login por link no e-mail (opcional, também grátis)

Para quem não tem conta Google, dá para ligar também o link no e-mail. Ponha `"login": ["google", "email"]` no config. O e-mail que vem com o Supabase é só para teste (manda poucos e-mails e só para a sua equipe), então ligue um SMTP grátis:

- **Gmail (grátis, sem domínio).** Ligue a verificação em duas etapas na sua conta Google, crie uma **senha de app** em https://myaccount.google.com/apppasswords e, no Supabase, em **Authentication → Emails → SMTP Settings**, use `smtp.gmail.com`, porta `587`, o seu Gmail como usuário e a senha de app. O Gmail manda até 500 e-mails por dia, o que sobra para uma turma.
- Deixe **Confirm email** ligado em **Authentication → Sign In / Providers → Email**. Com ele desligado, alguém poderia criar uma conta com o e-mail de um aluno.
- Em **Authentication → Emails → Templates**, troque o texto de **Magic Link** e de **Confirm signup** para português. Sugestão:

   Assunto: `Seu link de acesso aos cursos do Specialist Agent`

   ```html
   <h2>Seu link de acesso</h2>
   <p>Clique no botão abaixo para entrar na área do aluno do Specialist Agent. O link vale por pouco tempo e só funciona uma vez.</p>
   <p><a href="{{ .ConfirmationURL }}">Entrar na área do aluno</a></p>
   <p>Se você não pediu este link, pode ignorar este e-mail.</p>
   ```

## 5. Ligar a área do aluno no site

1. No Supabase, clique em **Connect** (no topo) ou abra **Project Settings → API Keys**. Copie o endereço do projeto (`https://xxxx.supabase.co`) e a **Publishable key** (começa com `sb_publishable_`). Se o seu projeto só mostrar as chaves antigas, use a **anon public**.
2. Preencha no `data/config.json`:
   ```json
   "cursos": {
    "supabaseUrl": "https://xxxx.supabase.co",
    "supabaseAnonKey": "sb_publishable_...",
    "login": ["google"],
    "bucket": "cursos",
    "listaEspera": "https://forms.gle/..."
   }
   ```
3. Rode `npm run build` e teste com `npm run dev`, abrindo http://localhost:4321/#cursos.

**Nunca** use a chave secreta (`sb_secret_...` ou a `service_role`). Ela dá acesso total ao banco e iria para o navegador de todo mundo. Se ela for colada no config, o build para com um aviso.

Quando a área do aluno está ligada, a política de privacidade e os termos ganham sozinhos uma seção sobre os cursos no próximo build.

## 6. Publicar os vídeos no YouTube

1. No YouTube Studio, envie o vídeo e, em **Visibilidade**, escolha **Não listado**.
2. Em **Mais opções**, deixe **Permitir incorporação** marcado. Sem isso, o vídeo não toca no site.
3. Copie o id do vídeo: é o pedaço depois de `youtu.be/` ou de `v=` no link (11 letras e números). Também pode colar o link inteiro: o site entende.

Por que "não listado" e não "privado": o vídeo privado só toca para até 50 contas Google convidadas uma a uma, e não funciona no site. O não listado não aparece em buscas nem no seu canal, mas quem tiver o link consegue assistir, então um aluno pode repassar o link. Para fechar isso, os caminhos pagos são o Vimeo (planos que só deixam o vídeo tocar no seu site) e a Panda Video (plataforma brasileira com proteção contra cópia). O site usa o modo de privacidade aprimorada do YouTube (`youtube-nocookie.com`).

## 7. Subir os PDFs

1. Abra **Storage** e o bucket `cursos`.
2. Crie uma pasta com o id do curso, por exemplo `zero-ao-deploy`. Dentro dela, organize como quiser, por exemplo `modulo-1`.
3. Envie os arquivos. Use nomes sem acento, sem espaço e sem símbolos: `aula-1.pdf`.
4. O caminho do arquivo (por exemplo `zero-ao-deploy/modulo-1/aula-1.pdf`) é o que vai na tabela `aulas`.

A primeira pasta precisa ser o id do curso: é assim que o Supabase sabe quem pode abrir cada arquivo. O site gera um link que vale por 1 hora e abre o PDF numa aba nova.

## 8. Liberar as aulas

Abra **Table Editor → aulas → Insert → Insert row** e preencha uma linha por aula:

| Coluna | Exemplo | O que é |
|---|---|---|
| `curso` | `zero-ao-deploy` | O id do curso |
| `modulo` | `1` | Número do módulo, na ordem do `data/cursos.json` |
| `ordem` | `1` | Número da aula dentro do módulo |
| `titulo` | `Arquivos, pastas e programas` | Só aparece se a aula não estiver no `data/cursos.json` |
| `video` | `dQw4w9WgXcQ` | Id ou link do vídeo não listado (pode ficar vazio) |
| `pdf` | `zero-ao-deploy/modulo-1/aula-1.pdf` | Caminho no bucket (pode ficar vazio) |

Aula sem linha aparece com cadeado para o aluno. Dá para liberar uma aula por semana, se quiser.

## 9. Matricular alunos

- **Um por um:** **Table Editor → matriculas → Insert → Insert row**, com o `email` e o `curso`.
- **Vários de uma vez (planilha):** monte um arquivo `.csv` com a primeira linha `email,curso` e um aluno por linha:
  ```
  email,curso
  maria@exemplo.com,zero-ao-deploy
  joao@exemplo.com,zero-ao-deploy
  ```
  Depois use **Table Editor → matriculas → Insert → Import data from CSV**. Serve também para turmas de prefeitura, em que o aluno não paga: a prefeitura manda a lista de e-mails e você importa.
- **Avise o aluno:** "Entre em specialistagent.com.br/#cursos com o mesmo e-mail da matrícula."
- **Tirar o acesso:** apague a linha da matrícula. O acesso acaba na hora; um link de PDF que já tinha sido aberto vale até completar 1 hora.

Maiúsculas no e-mail não fazem diferença.

## 10. Abrir as inscrições

1. Crie o produto na Hotmart ou na Kiwify e copie o link da página de compra.
2. No `data/cursos.json`, mude o curso para `"status": "aberto"` e preencha `checkout` e `preco`.
3. Rode `npm test` e publique.

**Direito de desistência:** em compra pela internet, o consumidor pode desistir em até 7 dias e receber o dinheiro de volta (Código de Defesa do Consumidor, art. 49). Deixe a garantia da plataforma em pelo menos 7 dias. O site já mostra esse aviso perto do botão de matrícula, e os termos de uso ganham a seção dos cursos. Quando houver reembolso, apague a matrícula.

## 11. Depois: matrícula automática pela compra (só a ideia)

Hoje a matrícula é feita à mão ou por planilha. O próximo passo é a compra matricular sozinha:

1. Criar uma **Edge Function** no Supabase (entra no plano grátis) com um endereço para receber o aviso de compra.
2. Cadastrar esse endereço como **webhook** na Hotmart ou na Kiwify.
3. A função confere o token secreto que a plataforma manda junto (na Hotmart, o hottok; na Kiwify, a assinatura do webhook) e ignora qualquer pedido sem ele.
4. Em compra aprovada, a função grava o e-mail do comprador e o curso em `matriculas`. Em reembolso ou chargeback, apaga a linha.
5. A função usa a chave secreta (`service_role`), guardada como segredo da própria função no Supabase. Ela nunca vai para o site nem para o GitHub.

## 12. Certificados (próximo passo)

O site já mostra "Certificado" nos cursos marcados com `certificado: true`, mas ainda não emite o documento. Como o progresso das aulas fica só no navegador do aluno, o certificado vai precisar de uma conferência do seu lado, como a entrega do projeto final no GitHub. Um caminho simples para começar: gerar o PDF a partir de um modelo e mandar por e-mail para quem concluiu.

## Limites do plano grátis do Supabase

- 1 GB para os PDFs e 10 GB de transferência por mês, somando banco, arquivos e funções. Um PDF de 2 MB aberto 1.000 vezes gasta 2 GB.
- Projeto grátis com pouco uso por 7 dias é pausado. Com alunos entrando toda semana isso não acontece. Se acontecer, o Supabase avisa por e-mail antes; para voltar, abra o projeto no painel e clique em **Resume project** (os dados ficam guardados por 90 dias).
- Até 50 mil alunos ativos por mês e até 2 projetos ativos de graça.
- Para não depender do Supabase: os cursos pagos podem ficar na área de membros da Hotmart, que não cobra mensalidade (só uma taxa por venda) e hospeda os vídeos. Veja `docs/CUSTO-ZERO.md`.

## Problemas comuns

| O que acontece | O que fazer |
|---|---|
| "Entrar com Google" mostra erro de provedor desligado | Ligue o Google em **Authentication → Sign In / Providers → Google** (item 4.3). |
| O Google diz que o app está em teste ou bloqueia o aluno | Publique o app na tela de consentimento (item 4.2) e confira que só `email`, `profile` e `openid` estão pedidos. |
| O aluno não recebe o e-mail (login por link) | Confira o SMTP do Gmail e a caixa de spam. Sem SMTP próprio, o Supabase só manda para a sua equipe. |
| "O link de acesso expirou ou já foi usado" | Peça outro link. Alguns e-mails de empresa (Outlook) abrem o link sozinhos para checar vírus e gastam o link. |
| O aluno entrou e diz que não está matriculado | Ele usou outra conta Google ou outro e-mail. Peça para sair e entrar com o e-mail da compra, ou corrija a matrícula. |
| O vídeo não toca | Confira se o vídeo está como "Não listado" e com "Permitir incorporação" marcado. |
| O PDF não abre | Confira se o caminho na tabela `aulas` é igual ao do arquivo no bucket, começando pelo id do curso. |
| Voltou do Google ou do e-mail e caiu na página inicial | Confira a **Site URL** e as **Redirect URLs** do item 4.1. |

## Testar antes de abrir a turma

1. Faça os itens 2 a 5.
2. Matricule o seu próprio e-mail num curso e libere uma aula com vídeo e PDF.
3. Abra o site, clique em **Entrar com Google** com a conta desse e-mail, assista, abra o PDF e marque a aula como concluída.
4. Entre com outra conta Google, sem matrícula, e confira que as aulas aparecem com cadeado.
