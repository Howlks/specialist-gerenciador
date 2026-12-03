// Privacy policy. The courses section only goes in with the student area or a lesson video;
// the Google account one, only with sign-in configured (on the site or in the app).
import { studentAreaOn, commentsOn, accountOn, contact, esc, language, loginMethods, renumber, responsibleParty, hasVideo, siteHost, supportChannels, type LegalContext, type GeneratedPage } from './common'
import { appPrivacy } from './app'

const googleAccount = {
  pt: `
<h2>0. Conta Google (opcional)</h2>
<ul>
<li>Entrar com o Google é opcional. Serve só para o seu Meu setup aparecer igual no site e no app dos seus computadores.</li>
<li>Pedimos o seu nome, e-mail e foto (para mostrar com qual conta você entrou) e a permissão <code>drive.appdata</code>, que dá acesso apenas a uma pasta oculta do próprio app no seu Google Drive. Não vemos nem mexemos em nenhum outro arquivo seu.</li>
<li>O arquivo <code>specialist-agent.json</code> fica no seu Drive, na sua conta. Ele guarda as suas escolhas do Meu setup, os computadores onde você usa o app (nome, sistema, um resumo do PC e o que está instalado) e as skills preparadas para o Claude.ai. Nada disso passa por servidor nosso: o site e o app falam direto com o Google.</li>
<li>No site, o acesso dura cerca de uma hora e fica guardado só no seu navegador. Ao sair, o acesso é revogado no Google.</li>
<li>Para apagar tudo, use "Apagar meus dados do Drive" no menu da conta, ou abra drive.google.com &gt; Configurações &gt; Gerenciar apps, escolha o Specialist Agent e apague os dados ocultos. Para tirar a permissão, acesse <a href="https://myaccount.google.com/permissions">myaccount.google.com/permissions</a>.</li>
</ul>`,
  en: `
<h2>0. Google account (optional)</h2>
<ul>
<li>Signing in with Google is optional. It only makes your My setup show up the same on the website and in the app on your computers.</li>
<li>We ask for your name, email and picture (to show which account you signed in with) and the <code>drive.appdata</code> permission, which only gives access to a hidden folder of the app itself in your Google Drive. We can't see or touch any other file of yours.</li>
<li>The <code>specialist-agent.json</code> file lives in your Drive, in your account. It stores your My setup choices, the computers where you use the app (name, system, a PC summary and what is installed) and the skills prepared for Claude.ai. None of it goes through our servers: the website and the app talk straight to Google.</li>
<li>On the website, access lasts about an hour and is stored only in your browser. When you sign out, access is revoked at Google.</li>
<li>To delete everything, use "Delete my data from Drive" in the account menu, or open drive.google.com &gt; Settings &gt; Manage apps, pick Specialist Agent and delete the hidden data. To remove the permission, go to <a href="https://myaccount.google.com/permissions">myaccount.google.com/permissions</a>.</li>
</ul>`,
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

function privacyCourses(lang: "pt" | "en", { aluno, video, login = ["google", "email"] }: { aluno: boolean; video: boolean; login?: string[] }) {
  if (!aluno && !video) return "";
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
  if (aluno) {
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
    s.sponsors && (pt ? "Apoios pelo GitHub Sponsors são processados pelo GitHub. Não recebemos dados de cartão." : "GitHub Sponsors payments are processed by GitHub. We don't receive card data."),
    s.pix && (pt ? "Pagamentos por Pix são processados pelo seu banco. No Pix, vemos o nome de quem pagou, como em qualquer Pix." : "Pix payments are processed by your bank. With Pix, we see the payer's name, as with any Pix transfer."),
  ].filter(Boolean);
  return `<h2>7. ${pt ? "Apoios" : "Donations"}</h2>\n<p>${parts.join(" ")}</p>\n`;
}

export function privacyPage(ctx: LegalContext): GeneratedPage {
  const { cfg } = ctx;
  const lang = language(ctx);
  const n = esc(cfg.marca.nome);
  const aluno = studentAreaOn(cfg);
  const courses = privacyCourses(lang, { aluno, video: hasVideo(ctx), login: loginMethods(cfg) }) + (accountOn(cfg) ? googleAccount[lang] : "") + (commentsOn(cfg) ? comments[lang] : "");
  const host = esc(siteHost(cfg));
  const donations = privacyDonations(lang, supportChannels(cfg));
  if (lang === "en") {
    const analytics = cfg.analytics
      ? `<p>We use cookie-free visit statistics (${esc(cfg.analytics)}) to know how many people use the website and which pages are opened most. These numbers don't identify you.</p>`
      : `<p>The website doesn't use analytics tools or tracking cookies.</p>`;
    const body = `
<p>This policy explains which data ${n} processes and why, in line with Brazil's General Data Protection Law (LGPD, Law 13,709/2018).</p>
<h2 id="responsavel">1. Who is responsible for the data</h2>
<p>${responsibleParty(cfg, lang)}. Privacy contact: ${contact(cfg, lang)}.</p>
<h2>2. What stays on your device</h2>
<ul>
<li>${aluno ? "The catalog doesn't ask you to sign up. Only the student area, for people taking a course, uses your email (see section {{ref:cursos}})." : "The website doesn't ask you to sign up."}</li>
<li>Your setup, filters, computer settings, the items you marked as installed and your language choice are stored in your browser and are not sent to us.</li>
<li>Graphics card detection uses information the browser itself provides, and it also stays on your device.</li>
<li>If you connect the website to the desktop app, your browser only remembers that you connected before.</li>
</ul>
<h2>3. The desktop app</h2>
${appPrivacy.en(host)}
<h2 id="hospedagem">4. Hosting and access logs</h2>
<p>As with any website, the hosting service may log technical access data, such as IP address, date, time and browser, for security and to comply with the law. When the law requires it, these logs are kept confidential for the legal period (Brazil's Internet Civil Framework, article 15).</p>
<h2>5. Analytics</h2>
${analytics}
<h2>6. External and affiliate links</h2>
<p>The catalog links to third-party websites, such as GitHub. Some links are affiliate links and are flagged. When you click, the destination website may use its own cookies, according to its policy.</p>
${donations}${courses}
<h2>8. Your rights</h2>
<p>You can ask for access to, correction or deletion of personal data we hold about you, among other rights under article 18 of the LGPD, through the contact above. You can also contact Brazil's National Data Protection Authority (ANPD).</p>
<h2>9. Children</h2>
<p>The website is not made for children and does not knowingly collect their data.</p>
<h2>10. Changes</h2>
<p>This policy may change. The date at the top shows the latest update.</p>
<p class="muted">This is a translation of the Portuguese policy. If there is any difference between them, the Portuguese version prevails.</p>`;
    return { titulo: "Privacy policy", descricao: `How ${cfg.marca.nome} handles personal data.`, corpo: renumber(body) };
  }
  const analytics = cfg.analytics
    ? `<p>Usamos estatísticas de visita sem cookies (${esc(cfg.analytics)}) para saber quantas pessoas usam o site e quais páginas mais abrem. Esses números não identificam você.</p>`
    : `<p>O site não usa ferramenta de estatística nem cookies de rastreamento.</p>`;
  const body = `
<p>Esta política explica, conforme a Lei Geral de Proteção de Dados (Lei 13.709/2018), quais dados o ${n} trata e por quê.</p>
<h2 id="responsavel">1. Quem cuida dos dados</h2>
<p>${responsibleParty(cfg, lang)}. Contato para assuntos de privacidade: ${contact(cfg, lang)}.</p>
<h2>2. O que fica só no seu aparelho</h2>
<ul>
<li>${aluno ? "O catálogo não pede cadastro. Só a área do aluno, para quem faz um curso, usa o seu e-mail (veja o item {{ref:cursos}})." : "O site não pede cadastro."}</li>
<li>O seu setup, os filtros, a configuração do computador, o que você marcou como instalado e a escolha de idioma ficam guardados no seu navegador e não são enviados para nós.</li>
<li>A detecção da placa de vídeo usa uma informação que o próprio navegador fornece e também fica no aparelho.</li>
<li>Se você conectar o site ao app para o computador, o navegador guarda só a lembrança de que vocês já se conectaram.</li>
</ul>
<h2>3. O app para o computador</h2>
${appPrivacy.pt(host)}
<h2 id="hospedagem">4. Hospedagem e registros de acesso</h2>
<p>Como em qualquer site, o serviço de hospedagem pode registrar dados técnicos de acesso, como endereço IP, data, hora e navegador, para segurança e para cumprir a lei. Quando a lei exige, esses registros são guardados em sigilo pelo prazo legal (Marco Civil da Internet, art. 15).</p>
<h2>5. Estatísticas</h2>
${analytics}
<h2>6. Links externos e de afiliado</h2>
<p>O catálogo leva a sites de terceiros, como o GitHub. Alguns links são de afiliado e aparecem sinalizados. Ao clicar, o site de destino pode usar cookies próprios, conforme a política dele.</p>
${donations}${courses}
<h2>8. Seus direitos</h2>
<p>Você pode pedir acesso, correção ou exclusão de dados pessoais que tenhamos sobre você, entre outros direitos do art. 18 da LGPD, pelo contato acima. Também pode falar com a Autoridade Nacional de Proteção de Dados (ANPD).</p>
<h2>9. Crianças</h2>
<p>O site não é feito para crianças e não coleta dados delas de propósito.</p>
<h2>10. Mudanças</h2>
<p>Esta política pode mudar. A data no topo mostra a última atualização.</p>`;
  return { titulo: "Política de privacidade", descricao: `Como o ${cfg.marca.nome} trata dados pessoais.`, corpo: renumber(body) };
}