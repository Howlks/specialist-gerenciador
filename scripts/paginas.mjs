// Páginas institucionais do site, em português e em inglês: termos de uso, privacidade, transparência e segurança.
// São geradas a partir de data/config.json, então mudar o responsável, o e-mail
// ou o CNPJ lá atualiza todas as páginas no próximo build.
import { SEG_IDS, TEXTOS } from "../src/textos.mjs";

const esc = (t) =>
  String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// Nome do arquivo de cada página em cada idioma. O build usa para os links, o hreflang e o sitemap.
export const PAGINAS = {
  termos: { pt: "termos.html", en: "terms.html" },
  privacidade: { pt: "privacidade.html", en: "privacy.html" },
  transparencia: { pt: "transparencia.html", en: "transparency.html" },
  seguranca: { pt: "seguranca.html", en: "security.html" },
};
const semHtml = (arquivo) => arquivo.replace(/\.html$/, "");
// Mesmos textos do site (src/textos.mjs), para a página de segurança falar igual aos selos.
const texto = (chave, lang) => {
  const par = TEXTOS[chave];
  return par ? String((lang === "en" && par[1]) || par[0]) : chave;
};
// Seções opcionais mudam a contagem: os títulos <h2> são numerados de novo, na ordem em que aparecem.
const renumerar = (html) => {
  let n = 0;
  return html.replace(/<h2>\d+\. /g, () => `<h2>${++n}. `);
};
// A área do aluno só existe quando o Supabase está configurado; vídeo e compra dependem dos cursos.
const alunoLigado = (cfg) => !!(cfg.cursos && String(cfg.cursos.supabaseUrl || "").trim());
// Como o aluno entra: "google" e/ou "email" (o mesmo padrão do site quando o campo não existe)
const loginDe = (cfg) => {
  const l = Array.isArray(cfg.cursos?.login) ? cfg.cursos.login.filter((x) => x === "google" || x === "email") : [];
  return l.length ? l : ["google", "email"];
};
const cursosCom = (ctx, teste) => (Array.isArray(ctx.cursos) ? ctx.cursos : []).some(teste);
const temVideo = (ctx) => cursosCom(ctx, (c) => (c.modulos || []).some((m) => (m.aulas || []).some((a) => a.video)));
const temVenda = (ctx) => cursosCom(ctx, (c) => !!c.checkout);

const UI = {
  pt: {
    htmlLang: "pt-BR",
    nav: ["Termos", "Privacidade", "Transparência", "Segurança"],
    outro: { nome: "English", lang: "en", hreflang: "en" },
    atualizado: (d) => `Atualizado em ${d}.`,
    rodape: (n) => `${n} não é afiliado à Anthropic. Claude e Claude Code são marcas da Anthropic. Os projetos do catálogo pertencem aos seus autores.`,
    inicio: "./",
    responsavel: "o responsável pelo projeto",
    contato: "pelos canais do projeto no GitHub",
  },
  en: {
    htmlLang: "en",
    nav: ["Terms", "Privacy", "Transparency", "Security"],
    outro: { nome: "Português", lang: "pt-BR", hreflang: "pt-BR" },
    atualizado: (d) => `Updated on ${d}.`,
    rodape: (n) => `${n} is not affiliated with Anthropic. Claude and Claude Code are trademarks of Anthropic. Catalog projects belong to their authors.`,
    inicio: "./?lang=en",
    responsavel: "the project owner",
    contato: "through the project's channels on GitHub",
  },
};

const idioma = (ctx) => (ctx.lang === "en" ? "en" : "pt");

function responsavel(cfg, lang) {
  const r = cfg.responsavel || {};
  const partes = [esc(r.nome || UI[lang].responsavel)];
  if (r.cnpj) partes.push("CNPJ " + esc(r.cnpj));
  return partes.join(", ");
}

function contato(cfg, lang) {
  const email = cfg.responsavel?.email;
  return email ? `<a href="mailto:${esc(email)}">${esc(email)}</a>` : UI[lang].contato;
}

function layout({ cfg, lang, pagina, titulo, descricao, datas, atualizado, corpo, marca }) {
  const ui = UI[lang];
  const nome = esc(cfg.marca.nome);
  const url = (cfg.marca.url || "").replace(/\/$/, "");
  const arquivos = PAGINAS[pagina];
  const outroLang = lang === "en" ? "pt" : "en";
  const data = (datas && datas[lang]) || atualizado || "";
  const alternativos = url
    ? [
        `<link rel="canonical" href="${url}/${semHtml(arquivos[lang])}">`,
        `<link rel="alternate" hreflang="pt-BR" href="${url}/${semHtml(arquivos.pt)}">`,
        `<link rel="alternate" hreflang="en" href="${url}/${semHtml(arquivos.en)}">`,
        `<link rel="alternate" hreflang="x-default" href="${url}/${semHtml(arquivos.pt)}">`,
      ].join("\n")
    : "";
  const links = ["termos", "privacidade", "transparencia", "seguranca"]
    .map((p, i) => `<a href="${PAGINAS[p][lang]}"${p === pagina ? ' aria-current="page"' : ""}>${ui.nav[i]}</a>`)
    .join("");
  return `<!doctype html>
<html lang="${ui.htmlLang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(titulo)} · ${nome}</title>
<meta name="description" content="${esc(descricao)}">
${alternativos}
<link rel="icon" href="favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="fonts/fonts.css">
<style>
:root{--bg:#f3f3f0;--surface:#fdfdfb;--ink:#17191c;--muted:#5b6169;--line:#dcddd6;--copper:#b05a22;
  --display:"Unbounded","Arial Rounded MT Bold","Segoe UI",system-ui,sans-serif;--body:"Figtree","Segoe UI",system-ui,-apple-system,sans-serif}
@media (prefers-color-scheme:dark){:root{--bg:#121417;--surface:#191c20;--ink:#e8eaed;--muted:#9aa1a9;--line:#2a2f35;--copper:#e8894a;color-scheme:dark}}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.65 var(--body);
  padding-left:max(16px,env(safe-area-inset-left,0px));padding-right:max(16px,env(safe-area-inset-right,0px))}
.wrap{max-width:760px;margin:0 auto;padding-block:28px 64px}
header{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px 16px;padding-bottom:18px;border-bottom:1px solid var(--line);margin-bottom:28px}
nav{display:flex;flex-wrap:wrap;gap:6px 16px;align-items:center}
.brand{display:flex;align-items:center;gap:9px;text-decoration:none;color:var(--ink);font:700 17px/1 var(--display)}
.brand b{color:var(--copper)}
.brand svg{width:28px;height:28px}
h1{font:700 clamp(26px,4vw,34px)/1.15 var(--display);letter-spacing:-.02em;margin:0 0 6px;text-wrap:balance}
h2{font:700 19px/1.3 var(--display);margin:30px 0 8px}
p,li{color:var(--ink)}
.muted{color:var(--muted);font-size:14px}
a{color:var(--copper)}
a:focus-visible{outline:2px solid var(--copper);outline-offset:2px;border-radius:3px}
ul{padding-left:20px}
li{margin:4px 0}
nav a{font-size:14px}
nav a[aria-current="page"]{color:var(--ink);text-decoration:none;font-weight:600}
nav .lang{border:1px solid var(--line);border-radius:999px;padding:2px 10px;text-decoration:none;font-weight:600}
code{font-size:.92em}
footer{margin-top:40px;padding-top:16px;border-top:1px solid var(--line);color:var(--muted);font-size:13.5px}
</style>
</head>
<body>
<div class="wrap">
<header><a class="brand" href="${ui.inicio}"><svg viewBox="5 10.9 54 54" aria-hidden="true">${marca}</svg><span>Specialist <b>Agent</b></span></a>
<nav>${links}<a class="lang" href="${arquivos[outroLang]}" hreflang="${ui.outro.hreflang}" lang="${ui.outro.lang}">${ui.outro.nome}</a></nav></header>
<main>
<h1>${esc(titulo)}</h1>
<p class="muted">${esc(ui.atualizado(data))}</p>
${corpo}
</main>
<footer>${esc(ui.rodape(cfg.marca.nome))}</footer>
</div>
</body>
</html>
`;
}

// Itens sobre o app para o computador: os mesmos fatos nos termos e na privacidade.
const appTermos = {
  pt: (n) => `
<ul>
<li>O app ${n} roda no seu computador. Ele instala, atualiza, liga e desliga projetos de terceiros, e sempre mostra o plano e pede a sua confirmação antes de mudar alguma coisa.</li>
<li>Para mostrar o que está instalado e as estatísticas de uso, ele lê as configurações do Claude Code (<code>~/.claude</code> e <code>~/.claude.json</code>) e o histórico local das sessões (<code>~/.claude/projects</code>). Essa leitura acontece só no seu computador, e nada disso é enviado para lugar nenhum.</li>
<li>Para procurar atualizações, ele fala com o GitHub (pelo git) e com specialistagent.com.br (os arquivos catalog.json e app.json), sem mandar nenhum identificador seu.</li>
<li>O site só conversa com o app pelo endereço local 127.0.0.1, depois que você conecta os dois, e só a partir do site oficial.</li>
<li>O app não tem telemetria. Conteúdo patrocinado e links de afiliado aparecem sinalizados, como no site.</li>
<li>As regras de responsabilidade do item 3 também valem para o que você instala pelo app.</li>
</ul>`,
  en: (n) => `
<ul>
<li>The ${n} app runs on your computer. It installs, updates, enables and disables third-party projects, and it always shows you the plan and asks for your confirmation before changing anything.</li>
<li>To show what is installed and your usage statistics, it reads your Claude Code settings (<code>~/.claude</code> and <code>~/.claude.json</code>) and your local session history (<code>~/.claude/projects</code>). This happens only on your computer, and none of it is sent anywhere.</li>
<li>To check for updates, it contacts GitHub (through git) and specialistagent.com.br (the catalog.json and app.json files), without sending any identifier of yours.</li>
<li>The website only talks to the app through the local address 127.0.0.1, after you connect the two, and only from the official website.</li>
<li>The app has no telemetry. Sponsored content and affiliate links are labeled, just like on the website.</li>
<li>The liability rules in section 3 also apply to what you install through the app.</li>
</ul>`,
};

const appPrivacidade = {
  pt: () => `
<ul>
<li>O app roda no seu computador e não pede cadastro.</li>
<li>Ele lê as configurações do Claude Code (<code>~/.claude</code> e <code>~/.claude.json</code>) e o histórico local das sessões (<code>~/.claude/projects</code>) só no seu computador, para mostrar o que está instalado e as suas estatísticas de uso. Nada disso é enviado para nós nem para ninguém.</li>
<li>Para procurar atualizações, ele consulta o GitHub (pelo git) e o site specialistagent.com.br (os arquivos catalog.json e app.json), sem enviar identificadores. Como em qualquer acesso, esses serviços podem registrar dados técnicos da conexão, como o endereço IP (veja o item 4).</li>
<li>O site só conversa com o app pelo endereço local 127.0.0.1, depois que você conecta os dois, e só a partir do site oficial. Essa conversa não sai do seu computador.</li>
<li>O app não tem telemetria: não mede o seu uso, não envia relatórios e não rastreia você.</li>
<li>Patrocínios e links de afiliado que aparecem no app são sinalizados, como no site.</li>
</ul>`,
  en: () => `
<ul>
<li>The app runs on your computer and doesn't ask you to sign up.</li>
<li>It reads your Claude Code settings (<code>~/.claude</code> and <code>~/.claude.json</code>) and your local session history (<code>~/.claude/projects</code>) only on your computer, to show what is installed and your usage statistics. None of it is sent to us or to anyone else.</li>
<li>To check for updates, it contacts GitHub (through git) and the specialistagent.com.br website (the catalog.json and app.json files), without sending identifiers. As with any connection, these services may log technical connection data, such as your IP address (see section 4).</li>
<li>The website only talks to the app through the local address 127.0.0.1, after you connect the two, and only from the official website. That conversation never leaves your computer.</li>
<li>The app has no telemetry: it doesn't measure your usage, send reports or track you.</li>
<li>Sponsorships and affiliate links shown in the app are labeled, just like on the website.</li>
</ul>`,
};

// Seção dos cursos nos termos: só aparece quando há venda de curso ou área do aluno ligada.
const cursosTermos = {
  pt: (n) => `
<h2>0. Cursos</h2>
<ul>
<li>Os cursos são feitos pela equipe do ${n}. Quando um curso é pago, a compra acontece numa plataforma de pagamento, que mostra o preço e as condições antes de você pagar.</li>
<li>Você tem 7 dias, contados da compra, para desistir e receber o dinheiro de volta, como garante o art. 49 do Código de Defesa do Consumidor. O pedido de reembolso é feito na própria plataforma onde você comprou.</li>
<li>O acesso às aulas e aos PDFs é pessoal. Não compartilhe os links nem os arquivos.</li>
</ul>`,
  en: (n) => `
<h2>0. Courses</h2>
<ul>
<li>Courses are made by the ${n} team. When a course is paid, the purchase happens on a payment platform, which shows the price and conditions before you pay.</li>
<li>You have 7 days from the purchase to cancel and get your money back, as guaranteed by article 49 of Brazil's Consumer Protection Code. You request the refund on the platform where you bought the course.</li>
<li>Access to lessons and PDFs is personal. Don't share the links or the files.</li>
</ul>`,
};

export function paginaTermos(ctx) {
  const { cfg } = ctx;
  const lang = idioma(ctx);
  const n = esc(cfg.marca.nome);
  const cursos = alunoLigado(cfg) || temVenda(ctx) ? cursosTermos[lang](n) : "";
  const corpo =
    lang === "en"
      ? `
<p>These terms apply to the ${n} website and tools. By using them, you agree to these terms.</p>
<h2>1. What ${n} is</h2>
<p>A free, open source catalog that organizes public GitHub projects, such as plugins, skills, mods, connectors and AI apps, and helps you install them on your computer.</p>
<h2>2. Third-party projects</h2>
<ul>
<li>${n} does not own, author or maintain the listed projects. Each project belongs to its authors and follows its own license.</li>
<li>${n} does not host, modify or redistribute the code of these projects. Everything is downloaded straight from the original repository.</li>
<li>Some projects have licenses that forbid commercial use or set conditions. Check the license before using a project in paid work.</li>
</ul>
<h2>3. Installer and liability</h2>
<ul>
<li>The installer shows the commands before running them. Review what it will do and each project's page.</li>
<li>You install and use everything at your own risk. The catalog relies on public signals, such as stars, which are not a security audit.</li>
<li>${n} is provided as is, without warranty. The people behind it are not liable for data loss, damage to your computer, costs, failures, misuse or license violations related to downloaded projects.</li>
</ul>
<h2>4. The desktop app</h2>
${appTermos.en(n)}
<h2>5. How the project is funded</h2>
<p>The catalog is free. The project is funded by community support, labeled sponsorships, flagged affiliate links and a Pro version with in-house content. None of this changes the catalog order. The details are on the <a href="${PAGINAS.transparencia.en}">transparency page</a>.</p>
${cursos}
<h2>6. Ethical use</h2>
<p>Use the projects legally. Clone someone's voice or face only with that person's permission. Download and use only content you have the right to use. Use the reverse engineering tools only on software, apps, sites and devices that are yours or that you are authorized to analyze, for security, study or interoperability, never to pirate software, get around copy protection or cheat in online games.</p>
<h2>7. Trademarks</h2>
<p>${n} is not affiliated with Anthropic. Claude and Claude Code are trademarks of Anthropic. Project names belong to their owners.</p>
<h2>8. Changes</h2>
<p>These terms may change. The date at the top shows the latest update.</p>
<h2>9. Contact</h2>
<p>Responsible party: ${responsavel(cfg, lang)}. Contact us at ${contato(cfg, lang)}.</p>
<p class="muted">This is a translation of the Portuguese terms. If there is any difference between them, the Portuguese version prevails.</p>`
      : `
<p>Estes termos valem para o site e para as ferramentas do ${n}. Ao usar, você concorda com eles.</p>
<h2>1. O que é o ${n}</h2>
<p>Um catálogo gratuito e de código aberto que organiza projetos públicos do GitHub, como plugins, skills, mods, conectores e programas de IA, e ajuda a instalar esses projetos no seu computador.</p>
<h2>2. Projetos de terceiros</h2>
<ul>
<li>O ${n} não é dono, autor nem mantenedor dos projetos listados. Cada projeto pertence aos seus autores e segue a própria licença.</li>
<li>O ${n} não hospeda, não modifica e não redistribui o código desses projetos. Tudo é baixado direto do repositório original.</li>
<li>Alguns projetos têm licença que proíbe uso comercial ou exige condições. Confira a licença antes de usar em trabalho pago.</li>
</ul>
<h2>3. Instalador e responsabilidade</h2>
<ul>
<li>O instalador mostra os comandos antes de rodar. Confira o que ele vai fazer e a página de cada projeto.</li>
<li>Você instala e usa por sua conta e risco. A vitrine usa sinais públicos, como estrelas, que não são auditoria de segurança.</li>
<li>O ${n} é oferecido como está, sem garantia. Os responsáveis não respondem por perda de dados, danos ao computador, custos, falhas, uso indevido ou violação de licenças ligados aos projetos baixados.</li>
</ul>
<h2>4. O app para o computador</h2>
${appTermos.pt(n)}
<h2>5. Como o projeto se mantém</h2>
<p>O catálogo é grátis. O projeto se mantém com apoios da comunidade, patrocínios identificados, links de afiliado sinalizados e uma versão Pro com conteúdo próprio. Nada disso muda a ordem da vitrine. Os detalhes estão na <a href="${PAGINAS.transparencia.pt}">página de transparência</a>.</p>
${cursos}
<h2>6. Uso ético</h2>
<p>Use os projetos de forma legal. Clonar a voz ou o rosto de alguém, só com autorização da pessoa. Baixe e use só conteúdo que você tem direito de usar. As ferramentas de engenharia reversa são para programas, apps, sites e aparelhos seus ou que você tem autorização para analisar, para segurança, estudo ou compatibilidade, nunca para piratear, burlar proteção contra cópia ou trapacear em jogos online.</p>
<h2>7. Marcas</h2>
<p>O ${n} não é afiliado à Anthropic. Claude e Claude Code são marcas da Anthropic. Os nomes dos projetos pertencem aos seus donos.</p>
<h2>8. Mudanças</h2>
<p>Estes termos podem mudar. A data no topo mostra a última atualização.</p>
<h2>9. Contato</h2>
<p>Responsável: ${responsavel(cfg, lang)}. Fale com a gente em ${contato(cfg, lang)}.</p>`;
  const titulo = lang === "en" ? "Terms of use" : "Termos de uso";
  const descricao = lang === "en" ? `Terms of use for ${cfg.marca.nome}.` : `Termos de uso do ${cfg.marca.nome}.`;
  return layout({ ...ctx, lang, pagina: "termos", titulo, descricao, corpo: renumerar(corpo) });
}

// Seção dos cursos na privacidade: só entra quando a área do aluno está ligada ou quando alguma aula tem vídeo.
function cursosPrivacidade(lang, { aluno, video, login = ["google", "email"] }) {
  if (!aluno && !video) return "";
  const pt = lang !== "en";
  const itens = [];
  const google = login.includes("google");
  const email = login.includes("email");
  const comoEntra = google && email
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
    itens.push(comoEntra);
    if (google)
      itens.push(
        pt
          ? "Ao entrar com o Google, recebemos o seu nome, a sua foto de perfil e o seu e-mail. Não temos acesso à sua senha nem a outros dados da sua conta."
          : "When you sign in with Google, we receive your name, profile picture and email. We don't get your password or any other data from your account.",
      );
    itens.push(
      pt
        ? "Guardamos o seu e-mail e os cursos em que você está matriculado, só para liberar as aulas e os PDFs. Esses dados ficam no Supabase, o serviço que hospeda a área do aluno."
        : "We store your email and the courses you're enrolled in, only to unlock lessons and PDFs. This data is kept on Supabase, the service that hosts the student area.",
      pt ? "A sessão de acesso fica guardada no seu navegador até você sair." : "Your sign-in session is stored in your browser until you sign out.",
      pt ? "Para apagar os seus dados da área do aluno, escreva para o contato do item 1." : "To delete your student area data, write to the contact in section 1.",
    );
  }
  itens.push(
    pt
      ? "Os vídeos das aulas passam pelo YouTube, no modo de privacidade aprimorada. Ao dar play, o YouTube pode registrar dados técnicos, conforme a política dele."
      : "Lesson videos play through YouTube in privacy-enhanced mode. When you press play, YouTube may log technical data under its own policy.",
    pt ? "O progresso das aulas, o que você marcou como concluído, fica só no seu navegador." : "Your lesson progress, what you marked as done, stays only in your browser.",
  );
  return `\n<h2>0. ${pt ? "Cursos" : "Courses"}</h2>\n<ul>\n${itens.map((x) => `<li>${x}</li>`).join("\n")}\n</ul>`;
}

export function paginaPrivacidade(ctx) {
  const { cfg } = ctx;
  const lang = idioma(ctx);
  const n = esc(cfg.marca.nome);
  const aluno = alunoLigado(cfg);
  const cursos = cursosPrivacidade(lang, { aluno, video: temVideo(ctx), login: loginDe(cfg) });
  if (lang === "en") {
    const analytics = cfg.analytics
      ? `<p>We use cookie-free visit statistics (${esc(cfg.analytics)}) to know how many people use the website and which pages are opened most. These numbers don't identify you.</p>`
      : `<p>The website doesn't use analytics tools or tracking cookies.</p>`;
    const corpo = `
<p>This policy explains which data ${n} processes and why, in line with Brazil's General Data Protection Law (LGPD, Law 13,709/2018).</p>
<h2>1. Who is responsible for the data</h2>
<p>${responsavel(cfg, lang)}. Privacy contact: ${contato(cfg, lang)}.</p>
<h2>2. What stays on your device</h2>
<ul>
<li>${aluno ? "The catalog doesn't ask you to sign up. Only the student area, for people taking a course, uses your email (see section 8)." : "The website doesn't ask you to sign up."}</li>
<li>Your setup, filters, computer settings, the items you marked as installed and your language choice are stored in your browser and are not sent to us.</li>
<li>Graphics card detection uses information the browser itself provides, and it also stays on your device.</li>
<li>If you connect the website to the desktop app, your browser only remembers that you connected before.</li>
</ul>
<h2>3. The desktop app</h2>
${appPrivacidade.en()}
<h2>4. Hosting and access logs</h2>
<p>As with any website, the hosting service may log technical access data, such as IP address, date, time and browser, for security and to comply with the law. When the law requires it, these logs are kept confidential for the legal period (Brazil's Internet Civil Framework, article 15).</p>
<h2>5. Analytics</h2>
${analytics}
<h2>6. External and affiliate links</h2>
<p>The catalog links to third-party websites, such as GitHub. Some links are affiliate links and are flagged. When you click, the destination website may use its own cookies, according to its policy.</p>
<h2>7. Donations</h2>
<p>GitHub Sponsors payments are processed by GitHub, and Pix payments by your bank. We don't receive card data. With Pix, we see the payer's name, as with any Pix transfer.</p>
${cursos}
<h2>8. Your rights</h2>
<p>You can ask for access to, correction or deletion of personal data we hold about you, among other rights under article 18 of the LGPD, through the contact above. You can also contact Brazil's National Data Protection Authority (ANPD).</p>
<h2>9. Children</h2>
<p>The website is not made for children and does not knowingly collect their data.</p>
<h2>10. Changes</h2>
<p>This policy may change. The date at the top shows the latest update.</p>
<p class="muted">This is a translation of the Portuguese policy. If there is any difference between them, the Portuguese version prevails.</p>`;
    return layout({ ...ctx, lang, pagina: "privacidade", titulo: "Privacy policy", descricao: `How ${cfg.marca.nome} handles personal data.`, corpo: renumerar(corpo) });
  }
  const analytics = cfg.analytics
    ? `<p>Usamos estatísticas de visita sem cookies (${esc(cfg.analytics)}) para saber quantas pessoas usam o site e quais páginas mais abrem. Esses números não identificam você.</p>`
    : `<p>O site não usa ferramenta de estatística nem cookies de rastreamento.</p>`;
  const corpo = `
<p>Esta política explica, conforme a Lei Geral de Proteção de Dados (Lei 13.709/2018), quais dados o ${n} trata e por quê.</p>
<h2>1. Quem cuida dos dados</h2>
<p>${responsavel(cfg, lang)}. Contato para assuntos de privacidade: ${contato(cfg, lang)}.</p>
<h2>2. O que fica só no seu aparelho</h2>
<ul>
<li>${aluno ? "O catálogo não pede cadastro. Só a área do aluno, para quem faz um curso, usa o seu e-mail (veja o item 8)." : "O site não pede cadastro."}</li>
<li>O seu setup, os filtros, a configuração do computador, o que você marcou como instalado e a escolha de idioma ficam guardados no seu navegador e não são enviados para nós.</li>
<li>A detecção da placa de vídeo usa uma informação que o próprio navegador fornece e também fica no aparelho.</li>
<li>Se você conectar o site ao app para o computador, o navegador guarda só a lembrança de que vocês já se conectaram.</li>
</ul>
<h2>3. O app para o computador</h2>
${appPrivacidade.pt()}
<h2>4. Hospedagem e registros de acesso</h2>
<p>Como em qualquer site, o serviço de hospedagem pode registrar dados técnicos de acesso, como endereço IP, data, hora e navegador, para segurança e para cumprir a lei. Quando a lei exige, esses registros são guardados em sigilo pelo prazo legal (Marco Civil da Internet, art. 15).</p>
<h2>5. Estatísticas</h2>
${analytics}
<h2>6. Links externos e de afiliado</h2>
<p>O catálogo leva a sites de terceiros, como o GitHub. Alguns links são de afiliado e aparecem sinalizados. Ao clicar, o site de destino pode usar cookies próprios, conforme a política dele.</p>
<h2>7. Apoios</h2>
<p>Apoios pelo GitHub Sponsors são processados pelo GitHub, e pagamentos por Pix, pelo seu banco. Não recebemos dados de cartão. No Pix, vemos o nome de quem pagou, como em qualquer Pix.</p>
${cursos}
<h2>8. Seus direitos</h2>
<p>Você pode pedir acesso, correção ou exclusão de dados pessoais que tenhamos sobre você, entre outros direitos do art. 18 da LGPD, pelo contato acima. Também pode falar com a Autoridade Nacional de Proteção de Dados (ANPD).</p>
<h2>9. Crianças</h2>
<p>O site não é feito para crianças e não coleta dados delas de propósito.</p>
<h2>10. Mudanças</h2>
<p>Esta política pode mudar. A data no topo mostra a última atualização.</p>`;
  return layout({ ...ctx, lang, pagina: "privacidade", titulo: "Política de privacidade", descricao: `Como o ${cfg.marca.nome} trata dados pessoais.`, corpo: renumerar(corpo) });
}

export function paginaTransparencia(ctx) {
  const { cfg } = ctx;
  const lang = idioma(ctx);
  const n = esc(cfg.marca.nome);
  const aluno = alunoLigado(cfg);
  const venda = temVenda(ctx);
  if (lang === "en") {
    const anunciar = cfg.anuncieEmail
      ? `<p>Want to advertise? Write to <a href="mailto:${esc(cfg.anuncieEmail)}">${esc(cfg.anuncieEmail)}</a>.</p>`
      : "";
    const corpo = `
<p>${n} is free. This page shows, with no fine print, where the money that keeps the project going comes from and what is never for sale.</p>
<h2>Where the money comes from</h2>
<ul>
<li><b>Community support.</b> Through GitHub Sponsors and Pix. Supporters don't get a better spot in the catalog.</li>
<li><b>Affiliate links.</b> When an app doesn't run on your computer, the website may suggest a graphics card rented by the hour or the part you're missing. These links carry the affiliate notice. Your price doesn't change.</li>
<li><b>Sponsorship.</b> A band kept apart from the catalog, always with the "Sponsored" label.</li>
<li><b>Pro version.</b> Premium packs made by our own team. Third-party projects are never sold.</li>
${venda ? "<li><b>Courses.</b> Courses made by our own team, with video lessons and PDFs. You have 7 days to cancel a purchase and get your money back.</li>\n" : ""}</ul>
<h2>What is never for sale</h2>
<ul>
<li>The catalog order, the stars, the filters and the PC check.</li>
<li>A project's place in the catalog, which follows public criteria, such as having 500 stars or more.</li>
<li>Your data. The ${aluno ? "catalog" : "website"} doesn't ask you to sign up, the desktop app has no telemetry, and the project doesn't sell anyone's information.</li>
</ul>
<h2>Sponsorship rules</h2>
<ul>
<li>It sits in its own band, with the "Sponsored" label, and never inside the list of projects. The same goes for the desktop app.</li>
<li>It has a written contract, with a start and an end date.</li>
<li>It is taken down if the sponsored product becomes unsafe or misleading.</li>
</ul>
${anunciar}
<p class="muted">This page follows the guidelines of Conar, Brazil's advertising self-regulation council, which treats affiliate commissions as advertising.</p>`;
    return layout({ ...ctx, lang, pagina: "transparencia", titulo: "Transparency", descricao: `How ${cfg.marca.nome} is funded.`, corpo });
  }
  const anunciar = cfg.anuncieEmail
    ? `<p>Quer anunciar? Escreva para <a href="mailto:${esc(cfg.anuncieEmail)}">${esc(cfg.anuncieEmail)}</a>.</p>`
    : "";
  const corpo = `
<p>O ${n} é gratuito. Esta página mostra, sem letra miúda, de onde vem o dinheiro que mantém o projeto e o que nunca está à venda.</p>
<h2>De onde vem o dinheiro</h2>
<ul>
<li><b>Apoio da comunidade.</b> Pelo GitHub Sponsors e por Pix. Quem apoia não ganha posição na vitrine.</li>
<li><b>Links de afiliado.</b> Quando um programa não roda no seu computador, o site pode sugerir uma placa de vídeo alugada por hora ou a peça que falta. Esses links aparecem com o aviso de afiliado. O preço para você não muda.</li>
<li><b>Patrocínio.</b> Uma faixa separada da vitrine, sempre com o selo "Patrocinado".</li>
<li><b>Versão Pro.</b> Packs premium feitos pela própria equipe. Projetos de terceiros nunca são vendidos.</li>
${venda ? "<li><b>Cursos.</b> Cursos feitos pela própria equipe, com aulas em vídeo e PDFs. Você tem 7 dias para desistir da compra e receber o dinheiro de volta.</li>\n" : ""}</ul>
<h2>O que nunca está à venda</h2>
<ul>
<li>A ordem da vitrine, as estrelas, os filtros e a checagem do PC.</li>
<li>A entrada de um projeto no catálogo, que segue critérios públicos, como ter 500 estrelas ou mais.</li>
<li>Os seus dados. O ${aluno ? "catálogo" : "site"} não pede cadastro, o app para o computador não tem telemetria, e o projeto não vende informação de ninguém.</li>
</ul>
<h2>Regras do patrocínio</h2>
<ul>
<li>Fica numa faixa própria, com o selo "Patrocinado", e nunca dentro da lista de projetos. Vale o mesmo no app para o computador.</li>
<li>Tem contrato por escrito, com início e fim.</li>
<li>Sai do ar se o produto patrocinado ficar inseguro ou enganoso.</li>
</ul>
${anunciar}
<p class="muted">Esta página segue o guia do Conar, que trata comissão de afiliado como publicidade.</p>`;
  return layout({ ...ctx, lang, pagina: "transparencia", titulo: "Transparência", descricao: `Como o ${cfg.marca.nome} se mantém.`, corpo });
}

// Página de segurança: curadoria, a checagem automática com as 8 verificações, o que acontece com um risco,
// como o app protege a pessoa e como avisar de um problema. As verificações e os avisos usam os mesmos
// textos do site (src/textos.mjs), então a página e os selos nunca se contradizem.
export function paginaSeguranca(ctx) {
  const { cfg } = ctx;
  const lang = idioma(ctx);
  const n = esc(cfg.marca.nome);
  const verificacoes = SEG_IDS.checks.map((id) => `<li><b>${esc(texto("seg.c." + id, lang))}.</b> ${esc(texto("seg.cd." + id, lang))}</li>`).join("\n");
  const avisos = SEG_IDS.achados.map((id) => `<li>${esc(texto("seg.f." + id, lang))}</li>`).join("\n");
  const selo = (k) => esc(texto("seg.b." + k, lang));
  const repo = String(cfg.comunidade?.repositorio || "").trim();
  const codigo = /^https:\/\/\S+$/.test(repo) ? ` <a href="${esc(repo)}">${esc(repo.replace(/^https:\/\//, ""))}</a>` : "";
  if (lang === "en") {
    const corpo = `
<p>${n} brings together projects made by other people. This page explains, with no fine print, what we do so you can install with peace of mind, what the automatic check looks at and what it can't guarantee.</p>
<h2>1. Curation</h2>
<ul>
<li>A project joins the catalog with <b>500 stars or more</b> on GitHub. Claude Code mods, which are recent, may join earlier, always with the new-project warning.</li>
<li>Before a project joins, a person reads its README and checks how to install it on Windows and Mac.</li>
<li>Everything is downloaded straight from the original repository or from the maker's website. ${n} doesn't host or modify anyone's code.</li>
<li>Sponsorship never changes the catalog order or the result of the check.</li>
</ul>
<h2>2. Automatic check every week</h2>
<p>Every week, a bot runs every project through 8 checks and publishes the result on its page, with the date and the version that was checked:</p>
<ul>
${verificacoes}
</ul>
<p>The result becomes a badge, shown on the card and on the page of each project:</p>
<ul>
<li><b>${selo("ok")}</b>: the check found no problems.</li>
<li><b>${selo("atencao")}</b>: it found things worth your attention, such as a new or idle project, or a file that reads passwords. It doesn't mean the project is dangerous, only that the details are worth reading.</li>
<li><b>${selo("risco")}</b>: it found something that can cause harm, such as sending data to the internet, deleting folders or hiding code.</li>
</ul>
<p>Some notes are just for your information, such as a project that runs automatically on every Claude action. They show up as "good to know" and never change the badge.</p>
<p>Bots make mistakes too. When our curators review a warning, the project page shows their note, and the badge changes if the warning was wrong.</p>
<h3>What each warning means</h3>
<ul>
${avisos}
</ul>
<h2>3. When the check finds a risk</h2>
<ul>
<li>The project gets the <b>${selo("risco")}</b> badge and is removed from the ready-made packs.</li>
<li>People who already have it installed get a warning in the app.</li>
<li>Our curators review the case. If the risk is confirmed, the project leaves the catalog. It only stays listed, with the warning, while the app still needs it to warn people who have it.</li>
</ul>
<h2>4. How the app and the installer protect you</h2>
<ul>
<li>The website and the scripts show every command before running it.</li>
<li>The app shows the plan and only installs after you confirm.</li>
<li>The website only talks to the app through the local address 127.0.0.1, and the app only accepts requests from the official website.</li>
<li>The app and the installer have no telemetry: they don't measure your usage or send reports.</li>
<li>The code of the website, the installer and the app is open source under the MIT license.${codigo}</li>
</ul>
<h2>5. What the check can't guarantee</h2>
<p>Stars and an automatic check are not a security audit. A project can change after the last check, and a bot doesn't understand everything. Before installing, review the commands and the project page, and install only what you'll use.</p>
<h2>6. Found a security problem?</h2>
<p>Write to ${contato(cfg, lang)} and tell us what you found, in which project or part of ${n}, and how to reproduce it. We reply within 72 hours.</p>
<ul>
<li>Please don't make the problem public before it's fixed.</li>
<li>If the problem is in the code of a catalog project, please also tell its authors on GitHub.</li>
</ul>
<p class="muted">Security contact in the standard format: <a href=".well-known/security.txt">/.well-known/security.txt</a>.</p>
<p class="muted">This is a translation of the Portuguese page. If there is any difference between them, the Portuguese version prevails.</p>`;
    return layout({ ...ctx, lang, pagina: "seguranca", titulo: "Security", descricao: `How ${cfg.marca.nome} checks catalog projects and protects the people who install them.`, corpo });
  }
  const corpo = `
<p>O ${n} junta projetos feitos por outras pessoas. Esta página explica, sem letra miúda, o que fazemos para você instalar com tranquilidade, o que a checagem automática olha e o que ela não consegue garantir.</p>
<h2>1. Curadoria</h2>
<ul>
<li>Entra no catálogo o projeto com <b>500 estrelas ou mais</b> no GitHub. Mods do Claude Code, que são recentes, podem entrar antes, sempre com o aviso de projeto novo.</li>
<li>Antes de um projeto entrar, uma pessoa lê o README e confere o jeito de instalar no Windows e no Mac.</li>
<li>Tudo é baixado direto do repositório original ou do site de quem fez o projeto. O ${n} não hospeda nem modifica o código de ninguém.</li>
<li>Patrocínio nunca muda a ordem da vitrine nem o resultado da checagem.</li>
</ul>
<h2>2. Checagem automática toda semana</h2>
<p>Toda semana, um robô passa cada projeto por 8 verificações e publica o resultado na página dele, com a data e a versão conferida:</p>
<ul>
${verificacoes}
</ul>
<p>O resultado vira um selo, que aparece no cartão e na página de cada projeto:</p>
<ul>
<li><b>${selo("ok")}</b>: a checagem não achou problemas.</li>
<li><b>${selo("atencao")}</b>: achou pontos que merecem a sua atenção, como um projeto novo ou parado, ou um arquivo que lê senhas. Não quer dizer que o projeto é perigoso, só que vale ler os detalhes.</li>
<li><b>${selo("risco")}</b>: achou algo que pode causar dano, como enviar dados para a internet, apagar pastas ou esconder código.</li>
</ul>
<p>Alguns avisos são só para você saber, como um projeto que roda sozinho a cada ação do Claude. Eles aparecem como "bom saber" e nunca mudam o selo.</p>
<p>Robôs também erram. Quando a curadoria confere um aviso, a página do projeto mostra a nota dela, e o selo muda se o aviso foi engano.</p>
<h3>O que cada aviso quer dizer</h3>
<ul>
${avisos}
</ul>
<h2>3. Quando a checagem acha um risco</h2>
<ul>
<li>O projeto ganha o selo <b>${selo("risco")}</b> e sai dos packs prontos.</li>
<li>Quem já tem o projeto instalado recebe um aviso no app.</li>
<li>A curadoria revisa o caso. Se o risco se confirmar, o projeto sai do catálogo. Ele só continua listado, com o aviso, enquanto o app precisar dele para avisar quem já tem.</li>
</ul>
<h2>4. Como o app e o instalador protegem você</h2>
<ul>
<li>O site e os scripts mostram cada comando antes de rodar.</li>
<li>O app mostra o plano e só instala depois que você confirma.</li>
<li>O site só conversa com o app pelo endereço local 127.0.0.1, e o app só aceita pedidos do site oficial.</li>
<li>O app e o instalador não têm telemetria: não medem o seu uso nem enviam relatórios.</li>
<li>O código do site, do instalador e do app é aberto, com licença MIT.${codigo}</li>
</ul>
<h2>5. O que a checagem não garante</h2>
<p>Estrelas e checagem automática não são auditoria de segurança. Um projeto pode mudar depois da última checagem, e um robô não entende tudo. Antes de instalar, confira os comandos e a página do projeto, e instale só o que você vai usar.</p>
<h2>6. Encontrou um problema de segurança?</h2>
<p>Escreva para ${contato(cfg, lang)} contando o que encontrou, em qual projeto ou parte do ${n}, e como reproduzir. Respondemos em até 72 horas.</p>
<ul>
<li>Pedimos que não divulgue o problema antes da correção.</li>
<li>Se o problema estiver no código de um projeto do catálogo, avise também os autores dele no GitHub.</li>
</ul>
<p class="muted">Contato de segurança no formato padrão: <a href=".well-known/security.txt">/.well-known/security.txt</a>.</p>`;
  return layout({ ...ctx, lang, pagina: "seguranca", titulo: "Segurança", descricao: `Como o ${cfg.marca.nome} checa os projetos do catálogo e protege quem instala.`, corpo });
}

// /.well-known/security.txt (RFC 9116): como avisar de um problema de segurança.
// Vale por um ano a partir do dia do build. A Action de toda segunda gera o site de novo, então a data não vence.
// A hora fica em 00:00 UTC para o arquivo não mudar quando o build roda mais de uma vez no mesmo dia.
export function montarSecurityTxt({ cfg, agora = new Date() }) {
  const url = String(cfg.marca?.url || "").replace(/\/$/, "");
  const email = String(cfg.responsavel?.email || "").trim();
  const politica = url ? `${url}/${semHtml(PAGINAS.seguranca.pt)}` : "";
  if (!email && !politica) return "";
  const expira = new Date(Date.UTC(agora.getUTCFullYear() + 1, agora.getUTCMonth(), agora.getUTCDate()));
  return (
    [
      `Contact: ${email ? "mailto:" + email : politica}`,
      `Expires: ${expira.toISOString()}`,
      "Preferred-Languages: pt, en",
      url ? `Canonical: ${url}/.well-known/security.txt` : "",
      politica ? `Policy: ${politica}` : "",
    ]
      .filter(Boolean)
      .join("\n") + "\n"
  );
}
