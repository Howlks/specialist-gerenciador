# Custo zero

Tudo no Specialist Agent roda sem mensalidade. O único gasto fixo é a renovação anual do domínio `specialistagent.com.br` no Registro.br, que já é seu. Sem ele, o site funciona igual no endereço grátis `herbertjulio.github.io/specialist-agent`.

| Parte | Como fica de graça | Limite do grátis | O que evitar |
|---|---|---|---|
| Site | GitHub Pages, branch `gh-pages`, publicado pela Action **Publicar o site**. Já é o que serve o domínio. | Repositório público e site de projeto aberto. | Vercel Hobby: o plano grátis da Vercel é só para uso pessoal e não comercial. Com patrocínio, afiliado ou venda de curso, ela pede o Pro (US$ 20 por mês). |
| Catálogo e checagem de segurança | GitHub Actions, toda segunda. | Grátis em repositório público. | Deixar o repositório privado: aí os minutos contam. |
| Gerenciador (agente local) | Instalado por um comando (`irm .../instalar.ps1 \| iex` ou `curl .../instalar.sh \| sh`), na pasta do usuário, sem administrador. O pacote é gerado pelas GitHub Actions, guardado nas Releases do GitHub e conferido pelo sha256 que o site publica. A janela abre no navegador e vira app no Chrome e no Edge. | Grátis em repositório público. | Lojas de aplicativo, conta de desenvolvedor e certificado de assinatura: não são necessários, porque nada é baixado como executável. |
| Atualização do gerenciador | O próprio agente lê o `/app.json` do site, baixa o pacote novo da Release e confere o sha256. | Grátis. | Servidor de atualização próprio. |
| Login e sincronização | Entrar com Google e um arquivo na pasta oculta do app no Google Drive da própria pessoa. Sem servidor e sem banco de dados nosso. Passo a passo em [CONTA.md](CONTA.md). | A API do Drive é grátis e os limites ficam muito acima do que o site e o gerenciador pedem. Com só escopos não sensíveis, o Google não exige verificação do app. | Supabase, Firebase ou banco próprio para guardar o setup das pessoas. |
| Área do aluno | Supabase grátis com **Entrar com Google**. Não precisa de serviço de e-mail. | 50 mil alunos por mês, 1 GB de PDFs, 2 projetos. O projeto pausa depois de 1 semana sem uso; voltar é grátis, no painel. | |
| Login por link no e-mail (opcional) | SMTP do Gmail com senha de app. | 500 e-mails por dia. | Serviço de e-mail pago. |
| Vídeos das aulas | YouTube como "Não listado". | | Vimeo e Panda Video, que são pagos. |
| Venda de cursos | Hotmart ou Kiwify. A área de membros da Hotmart não tem mensalidade nem taxa de adesão: só cobra uma taxa quando vende. A plataforma cuida do pagamento e do reembolso de 7 dias. | Taxa por venda. | Gateway próprio. |
| Curso grátis e turma da prefeitura | Aulas com `previa: true` abertas no site, ou matrícula em lote na área do aluno pelo CSV. | | |
| Textos legais | Os termos e a privacidade já saem prontos no build. A seção de cursos só repete a regra do CDC e manda o reembolso para a plataforma de venda. Para tirar dúvidas, o Sebrae atende MEI de graça. | | |
| Lista de espera | Google Forms ou Tally. | | |
| Conector MCP e linha de comando | npm, grátis para pacote público. A Action **Lançar versão** usa a publicação confiável do npm, sem token guardado. | | |
| Vitrine da comunidade | Cada pack é uma issue no GitHub; só entra o que tiver o rótulo `aprovado`. Uma Action monta a lista e o site publica. | Grátis em repositório público. | Banco de dados para moderar envios. |

## Como trocar o que é pago pelo grátis

- **Site no domínio:** o domínio já aponta para o GitHub Pages. Quando a `v3` virar a branch principal, a Action **Publicar o site** mantém o site atualizado sozinha. Até lá, publique com `npm run build` e `npm run publicar` (veja [PUBLICAR.md](PUBLICAR.md)).
- **Área do aluno sem e-mail:** siga o item 4 de [CURSOS.md](CURSOS.md). O `data/config.json` já vem com `"login": ["google"]`.
