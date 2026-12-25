// Privacy policy. The courses section only goes in with the student area or a lesson video;
// the Google account one, only with sign-in configured (on the site or in the app).
import { studentAreaOn, commentsOn, tipsOn, socialOn, accountOn, contact, esc, language, loginMethods, renumber, responsibleParty, hasVideo, siteHost, supportChannels, type LegalContext, type GeneratedPage } from './common'
import { appPrivacy } from './app'

const LIMITED_USE_URL = "https://developers.google.com/terms/api-services-user-data-policy";

const googleAccount = {
  pt: `
<h2 id="conta">0. Conta Google (opcional)</h2>
<ul>
<li>Entrar com o Google é opcional. Serve só para o seu Meu setup aparecer igual no site e no app dos seus computadores.</li>
<li>Pedimos o seu nome, e-mail e foto (para mostrar com qual conta você entrou) e a permissão <code>drive.appdata</code>, que dá acesso apenas a uma pasta oculta do próprio app no seu Google Drive. Não vemos nem mexemos em nenhum outro arquivo seu.</li>
<li>O arquivo <code>specialist-agent.json</code> fica no seu Drive, na sua conta. Ele guarda as suas escolhas do Meu setup, os computadores onde você usa o app (nome, sistema, um resumo do PC e o que está instalado) e as skills preparadas para o Claude.ai. Nada disso passa por servidor nosso: o site e o app falam direto com o Google.</li>
<li>O site só chama o Google quando você clica para entrar. Nesse momento ele carrega o script de login de accounts.google.com, e o Google recebe dados técnicos da conexão, como o IP, e pode gravar cookies próprios (como o <code>NID</code>), conforme a política dele. Enquanto a sua conta estiver lembrada neste navegador, o script também carrega quando você abre o site. Quem nunca entrou, ou saiu da conta, não tem nenhum contato com o Google por causa do login.</li>
<li>No site, o acesso dura cerca de uma hora e fica guardado só no seu navegador. Ao sair, o site esquece o acesso neste navegador sem avisar o Google, para que o app nos seus computadores siga conectado. "Apagar meus dados do Drive" tira o acesso no Google, em todos os computadores.</li>
<li>No app para o computador, a permissão fica num arquivo dentro da sua pasta de usuário, que só o seu usuário lê, até você sair da conta.</li>
<li>Se você clicar em "Fazer cópia agora" no app, a mesma pasta oculta recebe também uma cópia da sua biblioteca e dos seus perfis do controlador de contexto (arquivos <code>specialist-agent-backup.json</code>, com o nome do computador e a data). Antes de enviar, o app tira os valores de <code>env</code>, os arquivos <code>.env</code> e os tokens e chaves nos formatos conhecidos, e troca o caminho da sua pasta de usuário por <code>~</code>. Ficam as 5 cópias mais novas de cada computador.</li>
<li>Para apagar tudo, cópias da biblioteca inclusive, use "Apagar meus dados do Drive" na página Minha conta, ou abra drive.google.com &gt; Configurações &gt; Gerenciar apps, escolha o Specialist Agent e apague os dados ocultos. Para tirar a permissão, acesse <a href="https://myaccount.google.com/permissions">myaccount.google.com/permissions</a>.</li>
<li>O uso que o Specialist Agent faz das informações recebidas das APIs do Google segue a <a href="${LIMITED_USE_URL}">Política de Dados do Usuário dos Serviços de API do Google</a>, incluindo os requisitos de Uso Limitado.</li>
</ul>`,
  en: `
<h2 id="conta">0. Google account (optional)</h2>
<ul>
<li>Signing in with Google is optional. It only makes your My setup show up the same on the website and in the app on your computers.</li>
<li>We ask for your name, email and picture (to show which account you signed in with) and the <code>drive.appdata</code> permission, which only gives access to a hidden folder of the app itself in your Google Drive. We can't see or touch any other file of yours.</li>
<li>The <code>specialist-agent.json</code> file lives in your Drive, in your account. It stores your My setup choices, the computers where you use the app (name, system, a PC summary and what is installed) and the skills prepared for Claude.ai. None of it goes through our servers: the website and the app talk straight to Google.</li>
<li>The website only contacts Google when you click to sign in. At that moment it loads the sign-in script from accounts.google.com, and Google receives technical connection data, such as your IP address, and may set its own cookies (such as <code>NID</code>), under its own policy. While your account is remembered in this browser, the script also loads when you open the website. If you never signed in, or you signed out, the sign-in feature makes no contact with Google.</li>
<li>On the website, access lasts about an hour and is stored only in your browser. When you sign out, the website forgets the access in this browser without telling Google, so the app on your computers stays connected. "Delete my data from Drive" removes the access at Google, on every computer.</li>
<li>In the desktop app, the permission is kept in a file inside your user folder, readable only by your user, until you sign out.</li>
<li>If you click "Back up now" in the app, the same hidden folder also gets a copy of your context controller library and profiles (<code>specialist-agent-backup.json</code> files, with the computer name and the date). Before sending, the app takes out <code>env</code> values, <code>.env</code> files, and tokens and keys in known formats, and replaces your user folder path with <code>~</code>. The 5 newest copies of each computer are kept.</li>
<li>To delete everything, library backups included, use "Delete my data from Drive" on the My account page, or open drive.google.com &gt; Settings &gt; Manage apps, pick Specialist Agent and delete the hidden data. To remove the permission, go to <a href="https://myaccount.google.com/permissions">myaccount.google.com/permissions</a>.</li>
<li>Specialist Agent's use and transfer of information received from Google APIs adheres to the <a href="${LIMITED_USE_URL}">Google API Services User Data Policy</a>, including the Limited Use requirements.</li>
</ul>`,
}

// Sending and opening a pack through Drive (site/drive-share.md R9): only with that feature on. It goes into the
// Google account section, after the drive.appdata line.
export const driveShareText = {
  pt: `<li>Se você usar "Salvar no Google Drive" ou "Abrir um pack do Drive", pedimos, só nesse clique, a permissão <code>drive.file</code>. Ela alcança apenas os arquivos que o site criou no seu Drive (o arquivo de texto com o link do pack) e os que você escolher na janela do Google. O site só lê o arquivo escolhido para achar o código do pack. Essa permissão fica apenas na memória da página: não é guardada no navegador e some quando você fecha ou recarrega a página.</li>`,
  en: `<li>If you use "Save to Google Drive" or "Open a pack from Drive", we ask, only in that click, for the <code>drive.file</code> permission. It only reaches the files the website created in your Drive (the text file with the pack link) and the ones you pick in Google's window. The website only reads the picked file to find the pack code. This permission stays only in the page's memory: it isn't stored in the browser and goes away when you close or reload the page.</li>`,
}

/** The Google account section with the drive.file line before its last item (the Limited Use statement). */
function withDriveShare(section: string, line: string) {
  if (!line) return section;
  const at = section.lastIndexOf("<li>");
  return `${section.slice(0, at)}${line}\n${section.slice(at)}`;
}

// Comments on packages (giscus): only with giscus configured. The frame comes from giscus.app and only loads on click.
const comments = {
  pt: `
<h2>0. Comentários</h2>
<ul>
<li>A página de cada pacote pode mostrar comentários. Eles são guardados nas Discussions do GitHub, no repositório do projeto, e são públicos.</li>
<li>O quadro de comentários vem do giscus (giscus.app) e só é carregado quando você clica em "Ver comentários". Antes disso, a página não chama esse serviço.</li>
<li>Para comentar ou reagir, você entra com a sua conta do GitHub e autoriza o app giscus. O que você escreve segue a política de privacidade do GitHub. Também dá para comentar direto no GitHub, sem autorizar o giscus.</li>
<li>Para apagar um comentário, apague-o no GitHub ou peça pelo contato acima.</li>
</ul>`,
  en: `
<h2>0. Comments</h2>
<ul>
<li>Each package page may show comments. They are stored in GitHub Discussions, in the project's repository, and are public.</li>
<li>The comment box comes from giscus (giscus.app) and only loads when you click "Show comments". Until then, the page doesn't call that service.</li>
<li>To comment or react, you sign in with your GitHub account and authorize the giscus app. What you write follows GitHub's privacy policy. You can also comment directly on GitHub, without authorizing giscus.</li>
<li>To delete a comment, delete it on GitHub or ask through the contact above.</li>
</ul>`,
}

// Community tips (operations/community-tips.md R21): only with community.tips on. The tip is a public GitHub issue.
const tips = {
  pt: `
<h2>0. Dicas da comunidade</h2>
<ul>
<li>Uma dica sobre um item do catálogo é enviada como issue pública no GitHub, no repositório do projeto. Depois que a curadoria aprova, o texto da dica e o seu usuário do GitHub aparecem no site, na página do item, e no gerenciador do computador.</li>
<li>Não guardamos a dica em outro lugar: o site e o gerenciador leem uma cópia dela, gerada a partir da issue. A foto do seu perfil não é usada.</li>
<li>Para tirar a dica do ar, feche a issue no GitHub ou peça pelo contato acima. Ela sai do site e do gerenciador na próxima atualização.</li>
</ul>`,
  en: `
<h2>0. Community tips</h2>
<ul>
<li>A tip about a catalog item is sent as a public GitHub issue, in the project's repository. Once curation approves it, the tip's text and your GitHub username show on the website, on the item page, and in the manager on the computer.</li>
<li>We don't keep the tip anywhere else: the website and the manager read a copy of it, made from the issue. Your profile picture is not used.</li>
<li>To take a tip down, close the issue on GitHub or ask through the contact above. It leaves the website and the manager at the next update.</li>
</ul>`,
};

// Links to videos and posts (operations/social-links.md R11): only with community.social on.
const social = {
  pt: `
<h2 id="links">0. Links para vídeos e posts</h2>
<ul>
<li>A página de um item pode mostrar links para vídeos e posts públicos de outras pessoas. Guardamos só o endereço, o título e o nome público de quem fez, sugeridos numa issue pública do GitHub e aprovados pela curadoria.</li>
<li>São links simples: a página não carrega nada da rede social. Ela só recebe a sua visita se você clicar.</li>
<li>Você fez um desses vídeos ou posts e quer tirar o link? Use "Pedir remoção" ao lado dele ou escreva para o contato do item {{ref:responsavel}}. Não precisa explicar o motivo.</li>
</ul>`,
  en: `
<h2 id="links">0. Links to videos and posts</h2>
<ul>
<li>An item page may show links to other people's public videos and posts. We keep only the address, the title and the public name of who made it, suggested in a public GitHub issue and approved by curation.</li>
<li>They are plain links: the page loads nothing from the social network. It only hears from you if you click.</li>
<li>Did you make one of these videos or posts and want the link out? Use "Request removal" next to it or write to the contact in section {{ref:responsavel}}. You don't need to give a reason.</li>
</ul>`,
};

function privacyCourses(lang: "pt" | "en", { student, video, login = ["google", "email"] }: { student: boolean; video: boolean; login?: string[] }) {
  if (!student && !video) return "";
  const pt = lang !== "en";
  const items: string[] = [];
  const google = login.includes("google");
  const email = login.includes("email");
  const signInMethods = google && email
    ? pt
      ? "Só quem faz um curso precisa entrar. Você entra com a sua conta Google ou por um link enviado ao seu e-mail, sem senha."
      : "Only people taking a course need to sign in. You sign in with your Google account or through a link sent to your email, with no password."
    : google
      ? pt
        ? "Só quem faz um curso precisa entrar. Você entra com a sua conta Google, sem criar senha."
        : "Only people taking a course need to sign in. You sign in with your Google account, without creating a password."
      : pt
        ? "Só quem faz um curso precisa entrar. O acesso é por um link enviado ao seu e-mail, sem senha."
        : "Only people taking a course need to sign in. Access is through a link sent to your email, with no password.";
  if (student) {
    items.push(signInMethods);
    if (google)
      items.push(
        pt
          ? "Ao entrar com o Google, recebemos o seu nome, a sua foto de perfil e o seu e-mail. Não temos acesso à sua senha nem a outros dados da sua conta."
          : "When you sign in with Google, we receive your name, profile picture and email. We don't get your password or any other data from your account.",
      );
    items.push(
      pt
        ? "Guardamos o seu e-mail e os cursos em que você está matriculado, só para liberar as aulas e os PDFs. Esses dados ficam no Supabase, o serviço que hospeda a área do aluno."
        : "We store your email and the courses you're enrolled in, only to unlock lessons and PDFs. This data is kept on Supabase, the service that hosts the student area.",
      pt ? "A sessão de acesso fica guardada no seu navegador até você sair." : "Your sign-in session is stored in your browser until you sign out.",
      pt ? "Para apagar os seus dados da área do aluno, escreva para o contato do item {{ref:responsavel}}." : "To delete your student area data, write to the contact in section {{ref:responsavel}}.",
    );
  }
  items.push(
    pt
      ? "Os vídeos das aulas passam pelo YouTube, no modo de privacidade aprimorada. Ao dar play, o YouTube pode registrar dados técnicos, conforme a política dele."
      : "Lesson videos play through YouTube in privacy-enhanced mode. When you press play, YouTube may log technical data under its own policy.",
    pt ? "O progresso das aulas, o que você marcou como concluído, fica só no seu navegador." : "Your lesson progress, what you marked as done, stays only in your browser.",
  );
  return `\n<h2 id="cursos">0. ${pt ? "Cursos" : "Courses"}</h2>\n<ul>\n${items.map((x) => `<li>${x}</li>`).join("\n")}\n</ul>`;
}

// Donations section: only with GitHub Sponsors or Pix turned on, and only about the ones that are on.
function privacyDonations(lang: "pt" | "en", s: { sponsors: boolean; pix: boolean }) {
  if (!s.sponsors && !s.pix) return "";
  const pt = lang !== "en";
  const parts = [
    s.sponsors && (pt ? "Doações pelo GitHub Sponsors são processadas pelo GitHub. Não recebemos dados de cartão." : "Donations through GitHub Sponsors are processed by GitHub. We don't receive card data."),
    s.pix && (pt ? "Doações por Pix são processadas pelo seu banco e vão para a conta da pessoa responsável (item {{ref:responsavel}}). No Pix, vemos o nome de quem doou e parte do CPF, como em qualquer Pix." : "Pix donations are processed by your bank and go to the account of the person responsible (section {{ref:responsavel}}). With Pix, we see the donor's name and part of their CPF, as with any Pix transfer."),
  ].filter(Boolean);
  return `<h2>7. ${pt ? "Doações" : "Donations"}</h2>\n<p>${parts.join(" ")}</p>\n`;
}

interface Features {
  account: boolean;
  comments: boolean;
  tips: boolean;
  social: boolean;
  sponsors: boolean;
  pix: boolean;
  student: boolean;
}

// What each use of personal data is for, its legal basis (LGPD art. 7) and how long it is kept (art. 9, I and II).
// Only the features turned on are listed.
function legalBases(lang: "pt" | "en", f: Features) {
  const pt = lang !== "en";
  const items = [
    pt
      ? "Mensagens que você manda para o contato: para responder. Base legal: legítimo interesse (art. 7º, IX) e, quando é um pedido sobre os seus dados, cumprimento de obrigação legal (art. 7º, II). Guardamos enquanto forem úteis para o atendimento e pelo tempo que a lei exigir."
      : "Messages you send to the contact: to answer them. Legal basis: legitimate interest (art. 7, IX) and, for a request about your data, compliance with a legal obligation (art. 7, II). We keep them while they are useful for the answer and for as long as the law requires.",
    f.account &&
      (pt
        ? "Conta Google: para o seu Meu setup aparecer igual em todo lugar. Base legal: o seu consentimento (art. 7º, I), que você retira saindo da conta e apagando os dados do Drive (item {{ref:conta}}). Os dados ficam no seu Drive até você apagar."
        : "Google account: to show your My setup the same everywhere. Legal basis: your consent (art. 7, I), which you withdraw by signing out and deleting the Drive data (section {{ref:conta}}). The data stays in your Drive until you delete it."),
    f.comments &&
      (pt
        ? "Comentários: você publica no GitHub, e nós só moderamos. Base legal: legítimo interesse (art. 7º, IX). Ficam lá até serem apagados."
        : "Comments: you publish them on GitHub, and we only moderate them. Legal basis: legitimate interest (art. 7, IX). They stay there until deleted."),
    f.tips &&
      (pt
        ? "Dicas da comunidade: você publica a dica numa issue do GitHub, e nós só aprovamos o que aparece. Base legal: legítimo interesse (art. 7º, IX). Aparecem enquanto a issue estiver aberta e aprovada."
        : "Community tips: you publish the tip in a GitHub issue, and we only approve what shows. Legal basis: legitimate interest (art. 7, IX). They show while the issue is open and approved."),
    f.social &&
      (pt
        ? "Links para vídeos e posts: mostramos o nome público de quem fez, para dar o crédito. Base legal: legítimo interesse sobre dados que a própria pessoa tornou públicos (art. 7º, IX e § 4º). Ficam até a página sair do ar ou alguém pedir a remoção."
        : "Links to videos and posts: we show the public name of who made them, to give credit. Legal basis: legitimate interest over data the person made public (art. 7, IX and § 4). They stay until the page goes away or someone asks for the removal."),
    f.sponsors &&
      (pt
        ? "GitHub Sponsors: o GitHub nos mostra o seu usuário do GitHub, o valor e, se você permitir, o seu e-mail. Usamos para agradecer e para as contas do projeto. Base legal: legítimo interesse e cumprimento de obrigação legal (art. 7º, IX e II)."
        : "GitHub Sponsors: GitHub shows us your GitHub username, the amount and, if you allow it, your email. We use them to thank you and for the project's accounts. Legal basis: legitimate interest and compliance with a legal obligation (art. 7, IX and II)."),
    f.pix &&
      (pt
        ? "Pix: o extrato com o nome e parte do CPF de quem doou fica guardado pelo prazo da lei fiscal, em geral 5 anos. Base legal: cumprimento de obrigação legal (art. 7º, II)."
        : "Pix: the bank statement with the donor's name and part of their CPF is kept for the period set by tax law, usually 5 years. Legal basis: compliance with a legal obligation (art. 7, II)."),
    f.student &&
      (pt
        ? "Área do aluno: o seu e-mail e as matrículas, para liberar as aulas. Base legal: execução de contrato (art. 7º, V). Ficam guardados enquanto você tiver matrícula, ou até você pedir para apagar."
        : "Student area: your email and enrollments, to unlock the lessons. Legal basis: performance of a contract (art. 7, V). They are kept while you are enrolled, or until you ask us to delete them."),
  ].filter(Boolean);
  const title = pt ? "Para que usamos dados, base legal e prazos" : "What we use data for, legal basis and retention";
  return `\n<h2>0. ${title}</h2>\n<ul>\n${items.map((x) => `<li>${x}</li>`).join("\n")}\n</ul>`;
}

// The outside services and where they are (international transfer, LGPD art. 33 and Resolution CD/ANPD 19/2024).
function outsideBrazil(lang: "pt" | "en", f: Features) {
  const pt = lang !== "en";
  const github = [
    pt ? "o site (GitHub Pages), o código e as versões do app" : "the website (GitHub Pages), the code and the app releases",
    pt ? "a contagem de estrelas do projeto" : "the project's star count",
    f.comments && (pt ? "os comentários" : "the comments"),
    f.tips && (pt ? "as dicas da comunidade" : "the community tips"),
    f.social && (pt ? "as sugestões de links" : "the link suggestions"),
    f.sponsors && "GitHub Sponsors",
  ].filter(Boolean) as string[];
  const githubList = github.length > 1 ? `${github.slice(0, -1).join(", ")} ${pt ? "e" : "and"} ${github[github.length - 1]}` : github[0];
  const items = [
    pt ? `GitHub (GitHub, Inc., Estados Unidos): ${githubList}.` : `GitHub (GitHub, Inc., United States): ${githubList}.`,
    pt ? "npm (do GitHub, Estados Unidos): entrega o conector que as IAs usam." : "npm (owned by GitHub, United States): delivers the connector the AIs use.",
    pt ? "Node.js (nodejs.org): o instalador baixa de lá uma cópia própria do Node.js." : "Node.js (nodejs.org): the installer downloads its own copy of Node.js from there.",
    pt ? "Sigstore (sigstore.dev): o agente busca de lá as chaves públicas para conferir a assinatura de uma versão nova." : "Sigstore (sigstore.dev): the agent fetches the public keys from there to check the signature of a new version.",
    f.account && (pt ? "Google (Google LLC, Estados Unidos): a entrada com o Google, só depois do seu clique, e o arquivo no seu Drive." : "Google (Google LLC, United States): signing in with Google, only after you click, and the file in your Drive."),
    f.comments && (pt ? "giscus (giscus.app): o quadro de comentários, só depois do clique." : "giscus (giscus.app): the comment box, only after you click."),
    f.student && (pt ? "Supabase: hospeda a área do aluno." : "Supabase: hosts the student area."),
    pt ? "YouTube: as miniaturas dos vídeos, quando a lista aparece, e o player, só quando você dá play. Instagram: só quando você dá play num vídeo." : "YouTube: the video thumbnails, when the list is shown, and the player, only when you play a video. Instagram: only when you play a video.",
  ].filter(Boolean);
  const title = pt ? "Serviços de terceiros e dados fora do Brasil" : "Third-party services and data outside Brazil";
  const closing = pt
    ? "Esses serviços tratam dados principalmente nos Estados Unidos. Por isso, os dados técnicos da conexão, como o IP, e o que você envia a eles podem ser tratados fora do Brasil, conforme a política de cada um. Nós não vendemos nem repassamos dados pessoais a ninguém."
    : "These services process data mainly in the United States. So technical connection data, such as your IP address, and what you send them may be processed outside Brazil, under each one's policy. We don't sell or pass personal data on to anyone.";
  return `\n<h2>0. ${title}</h2>\n<ul>\n${items.map((x) => `<li>${x}</li>`).join("\n")}\n</ul>\n<p>${closing}</p>`;
}

export function privacyPage(ctx: LegalContext): GeneratedPage {
  const { cfg } = ctx;
  const lang = language(ctx);
  const n = esc(cfg.brand.name);
  const student = studentAreaOn(cfg);
  const account = accountOn(cfg) ? withDriveShare(googleAccount[lang], ctx.driveShare ? driveShareText[lang] : "") : "";
  const courses = privacyCourses(lang, { student, video: hasVideo(ctx), login: loginMethods(cfg) }) + account + (commentsOn(cfg) ? comments[lang] : "") + (tipsOn(cfg) ? tips[lang] : "") + (socialOn(cfg) ? social[lang] : "");
  const host = esc(siteHost(cfg));
  const support = supportChannels(cfg);
  const donations = privacyDonations(lang, support);
  const features: Features = { account: accountOn(cfg), comments: commentsOn(cfg), tips: tipsOn(cfg), social: socialOn(cfg), sponsors: support.sponsors, pix: support.pix, student: student };
  const usesAndServices = legalBases(lang, features) + outsideBrazil(lang, features);
  if (lang === "en") {
    const analytics = cfg.analytics
      ? `<p>We use cookie-free visit statistics (${esc(cfg.analytics)}) to know how many people use the website and which pages are opened most. These numbers don't identify you.</p>`
      : `<p>The website doesn't use analytics tools or tracking cookies.</p>`;
    const body = `
<p>This policy explains which data ${n} processes and why, in line with Brazil's General Data Protection Law (LGPD, Law 13,709/2018).</p>
<h2 id="responsavel">1. Who is responsible for the data</h2>
<p>${responsibleParty(cfg, lang)}. Privacy contact: ${contact(cfg, lang)}.</p>
<p>As a small-scale processing agent, the person responsible does not appoint a data protection officer (Resolution CD/ANPD 2/2022, article 11). The contact above is the channel for privacy matters and for your rights.</p>
<h2>2. What stays on your device</h2>
<ul>
<li>${student ? "The catalog doesn't ask you to sign up. Only the student area, for people taking a course, uses your email (see section {{ref:cursos}})." : "The website doesn't ask you to sign up."}</li>
<li>Your setup, filters, computer settings, the items you marked as installed and your language choice are stored in your browser and are not sent to us.</li>
<li>Graphics card detection uses information the browser itself provides, and it also stays on your device.</li>
<li>If you connect the website to the desktop app, your browser only remembers that you connected before.</li>
<li>If you type your GitHub username on the "My account" page, it stays only in this browser: it goes neither to your Drive nor to us. The page uses it only to filter the public catalog.</li>
</ul>
<h2>3. The desktop app</h2>
${appPrivacy.en(host)}
<h2 id="hospedagem">4. Hosting and access logs</h2>
<p>The website is hosted on GitHub Pages. As with any website, GitHub logs technical data about visitors, such as the IP address, for security, under its own privacy policy. We don't receive or keep these logs.</p>
<h2>5. Analytics</h2>
${analytics}
<h2>6. External and affiliate links</h2>
<p>The catalog links to third-party websites, such as GitHub. Some links are affiliate links and are flagged. When you click, the destination website may use its own cookies, according to its policy.</p>
<p>When you click a link to GitHub, your browser tells GitHub the website's address (${host}), only the domain and not the page you were on. GitHub shows that address to a repository's maintainers on its Traffic page. We don't count these clicks or visits.</p>
<p>Some pages show authors' profile pictures, which come from GitHub: when the page loads, GitHub receives technical connection data, such as your IP address. To show the project's stars and forks, the browser asks GitHub's public API (api.github.com), with no cookie, when the page opens, when you come back to the tab and every 5 minutes while it is open, so GitHub receives the same technical data; the answer, two public numbers, stays in that tab until it is closed and is used again without a new request for at most a minute. The thumbnails of creators' videos come from YouTube (i.ytimg.com, with no cookie) when the list of videos is shown, so YouTube receives the same technical data. The videos themselves (YouTube in privacy-enhanced mode, or Instagram) only load after you click; from then on, that service's rules apply.</p>
${donations}${courses}${usesAndServices}
<h2>8. Your rights</h2>
<p>You can ask for confirmation that we process your data, access, correction, anonymization, blocking or deletion, portability, information about who we share data with, and withdrawal of consent, among other rights under article 18 of the LGPD, through the contact above. Requests are free and we answer within 15 days. We may ask you to confirm that the request is really yours. You can also complain to Brazil's National Data Protection Authority (ANPD).</p>
<h2>9. Children</h2>
<p>${n} is made for people who set up programming and AI tools, not for children and teenagers. The website has no chat and no advertising profile, and does not knowingly collect their data. The Google account and the comments follow Google's and GitHub's minimum ages. If you learn that we hold a child's data, write to the contact above and we will delete it.</p>
<h2>10. Changes</h2>
<p>This policy may change. The date at the top shows the latest update.</p>
<p class="muted">This is a translation of the Portuguese policy. If there is any difference between them, the Portuguese version prevails.</p>`;
    return { title: "Privacy policy", description: `What ${cfg.brand.name} reads on your computer, what stays in your browser, which services your browser and the manager contact, and how to delete your data.`, body: renumber(body) };
  }
  const analytics = cfg.analytics
    ? `<p>Usamos estatísticas de visita sem cookies (${esc(cfg.analytics)}) para saber quantas pessoas usam o site e quais páginas mais abrem. Esses números não identificam você.</p>`
    : `<p>O site não usa ferramenta de estatística nem cookies de rastreamento.</p>`;
  const body = `
<p>Esta política explica, conforme a Lei Geral de Proteção de Dados (Lei 13.709/2018), quais dados o ${n} trata e por quê.</p>
<h2 id="responsavel">1. Quem cuida dos dados</h2>
<p>${responsibleParty(cfg, lang)}. Contato para assuntos de privacidade: ${contact(cfg, lang)}.</p>
<p>Como agente de tratamento de pequeno porte, o responsável não indica encarregado de dados (Resolução CD/ANPD nº 2/2022, art. 11). O contato acima é o canal para assuntos de privacidade e para os seus direitos.</p>
<h2>2. O que fica só no seu aparelho</h2>
<ul>
<li>${student ? "O catálogo não pede cadastro. Só a área do aluno, para quem faz um curso, usa o seu e-mail (veja o item {{ref:cursos}})." : "O site não pede cadastro."}</li>
<li>O seu setup, os filtros, a configuração do computador, o que você marcou como instalado e a escolha de idioma ficam guardados no seu navegador e não são enviados para nós.</li>
<li>A detecção da placa de vídeo usa uma informação que o próprio navegador fornece e também fica no aparelho.</li>
<li>Se você conectar o site ao app para o computador, o navegador guarda só a lembrança de que vocês já se conectaram.</li>
<li>Se você digitar o seu usuário do GitHub na página "Minha conta", ele fica só neste navegador: não vai para o seu Drive nem para nós. A página usa o usuário só para filtrar o catálogo, que é público.</li>
</ul>
<h2>3. O app para o computador</h2>
${appPrivacy.pt(host)}
<h2 id="hospedagem">4. Hospedagem e registros de acesso</h2>
<p>O site é hospedado no GitHub Pages. Como em qualquer site, o GitHub registra dados técnicos de quem visita, como o endereço IP, por segurança, conforme a política de privacidade dele. Nós não recebemos nem guardamos esses registros.</p>
<h2>5. Estatísticas</h2>
${analytics}
<h2>6. Links externos e de afiliado</h2>
<p>O catálogo leva a sites de terceiros, como o GitHub. Alguns links são de afiliado e aparecem sinalizados. Ao clicar, o site de destino pode usar cookies próprios, conforme a política dele.</p>
<p>Quando você clica num link para o GitHub, o navegador conta ao GitHub o endereço do site (${host}), só o domínio, e não a página em que você estava. O GitHub mostra esse endereço a quem mantém o repositório, na página Traffic. Nós não contamos esses cliques nem essas visitas.</p>
<p>Algumas páginas mostram a foto de perfil de autores, que vem do GitHub: ao carregar a página, o GitHub recebe dados técnicos da conexão, como o IP. Para mostrar as estrelas e os forks do projeto, o navegador consulta a API pública do GitHub (api.github.com), sem cookie, quando a página abre, quando você volta para a aba e a cada 5 minutos enquanto ela está aberta, então o GitHub recebe os mesmos dados técnicos; a resposta, dois números públicos, fica nessa aba até ela ser fechada e só é reaproveitada sem nova consulta por no máximo um minuto. As miniaturas dos vídeos de criadores vêm do YouTube (i.ytimg.com, sem cookie) quando a lista de vídeos aparece, então o YouTube recebe os mesmos dados técnicos. Os vídeos em si (YouTube, no modo de privacidade aprimorada, ou Instagram) só carregam depois que você clica; a partir daí, valem as regras do serviço.</p>
${donations}${courses}${usesAndServices}
<h2>8. Seus direitos</h2>
<p>Você pode pedir a confirmação de que tratamos dados seus, acesso, correção, anonimização, bloqueio ou exclusão, portabilidade, informação sobre com quem compartilhamos e a revogação do consentimento, entre outros direitos do art. 18 da LGPD, pelo contato acima. O pedido é gratuito e respondemos em até 15 dias. Podemos pedir uma confirmação de que o pedido é mesmo seu. Também pode reclamar à Autoridade Nacional de Proteção de Dados (ANPD).</p>
<h2>9. Crianças</h2>
<p>O ${n} é feito para quem configura ferramentas de programação e de IA, não para crianças e adolescentes. O site não tem chat nem perfil de publicidade e não coleta dados deles de propósito. A conta Google e os comentários seguem as idades mínimas do Google e do GitHub. Se você souber que temos dados de uma criança, escreva para o contato acima e nós apagamos.</p>
<h2>10. Mudanças</h2>
<p>Esta política pode mudar. A data no topo mostra a última atualização.</p>`;
  return { title: "Política de privacidade", description: `O que o ${cfg.brand.name} lê no seu computador, o que fica no seu navegador, com quais serviços o navegador e o gerenciador falam e como apagar os seus dados.`, body: renumber(body) };
}