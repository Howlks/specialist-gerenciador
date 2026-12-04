import { appTerms } from './app'
import { PAGES, studentAreaOn, contactPhrase, esc, language, renumber, responsibleParty, hasSale, siteHost, supportNames, type LegalContext, type GeneratedPage } from './common'

// Courses section in the terms: only shows when there is a course sale or the student area is turned on.
// The 7 days to withdraw (art. 49 of the CDC) only with a course for sale.
const termsCourses = {
  pt: (n: string, sale: boolean) => `
<h2>0. Cursos</h2>
<ul>
<li>Os cursos são feitos pela equipe do ${n}. Quando um curso é pago, a compra acontece numa plataforma de pagamento, que mostra o preço e as condições antes de você pagar.</li>
${sale ? "<li>Você tem 7 dias, contados da compra, para desistir e receber o dinheiro de volta, como garante o art. 49 do Código de Defesa do Consumidor. O pedido de reembolso é feito na própria plataforma onde você comprou.</li>\n" : ""}<li>O acesso às aulas e aos PDFs é pessoal. Não compartilhe os links nem os arquivos.</li>
</ul>`,
  en: (n: string, sale: boolean) => `
<h2>0. Courses</h2>
<ul>
<li>Courses are made by the ${n} team. When a course is paid, the purchase happens on a payment platform, which shows the price and conditions before you pay.</li>
${sale ? "<li>You have 7 days from the purchase to cancel and get your money back, as guaranteed by article 49 of Brazil's Consumer Protection Code. You request the refund on the platform where you bought the course.</li>\n" : ""}<li>Access to lessons and PDFs is personal. Don't share the links or the files.</li>
</ul>`,
};

// How the project is funded: names only the support channels turned on in `apoio`.
const funding = {
  pt: (names: string) =>
    names
      ? `O projeto se mantém com doações (${esc(names)}) e com links de afiliado sinalizados.`
      : "O projeto se mantém com links de afiliado sinalizados. As doações ainda não estão abertas.",
  en: (names: string) =>
    names
      ? `The project is funded by donations (${esc(names)}) and by flagged affiliate links.`
      : "The project is funded by flagged affiliate links. Donations are not open yet.",
};

export function termsPage(ctx: LegalContext): GeneratedPage {
  const { cfg } = ctx;
  const lang = language(ctx);
  const n = esc(cfg.marca.nome);
  const host = esc(siteHost(cfg));
  const sale = hasSale(ctx);
  const courses = studentAreaOn(cfg) || sale ? termsCourses[lang](n, sale) : "";
  const names = supportNames(cfg, lang);
  const body =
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
<h2 id="responsabilidade">3. Installer and liability</h2>
<ul>
<li>The installer shows the commands before running them. Review what it will do and each project's page.</li>
<li>You install and use everything at your own risk. The catalog relies on public signals, such as stars, which are not a security audit.</li>
<li>${n} is provided as is, without warranty, to the extent the law allows. To the same extent, the people behind it are not liable for data loss, damage to your computer, costs, failures, misuse or license violations related to downloaded projects.</li>
</ul>
<h2>4. The desktop app</h2>
${appTerms.en(n, host)}
<h2>5. How the project is funded</h2>
<p>The catalog is free and has no ads. ${funding.en(names)} None of this changes the catalog order. The details are on the <a href="${"/" + PAGES.transparencia.en}">transparency page</a>.</p>
${courses}
<h2>6. Ethical use</h2>
<p>Use the projects legally. Clone someone's voice or face only with that person's permission. Download and use only content you have the right to use. Use the reverse engineering tools only on software, apps, sites and devices that are yours or that you are authorized to analyze, for security, study or interoperability, never to pirate software, get around copy protection or cheat in online games.</p>
<h2>7. Trademarks</h2>
<p>${n} is not affiliated with Anthropic. Claude and Claude Code are trademarks of Anthropic. Project names belong to their owners.</p>
<h2>8. Applicable law</h2>
<p>These terms are governed by Brazilian law. Nothing in them takes away rights the law gives you, such as those in Brazil's Consumer Protection Code.</p>
<h2>8. Changes</h2>
<p>These terms may change. The date at the top shows the latest update.</p>
<h2>9. Contact</h2>
<p>Responsible party: ${responsibleParty(cfg, lang)}. Contact us ${contactPhrase(cfg, lang, "at")}.</p>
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
<h2 id="responsabilidade">3. Instalador e responsabilidade</h2>
<ul>
<li>O instalador mostra os comandos antes de rodar. Confira o que ele vai fazer e a página de cada projeto.</li>
<li>Você instala e usa por sua conta e risco. A vitrine usa sinais públicos, como estrelas, que não são auditoria de segurança.</li>
<li>O ${n} é oferecido como está, sem garantia, nos limites permitidos pela lei. Nesses mesmos limites, os responsáveis não respondem por perda de dados, danos ao computador, custos, falhas, uso indevido ou violação de licenças ligados aos projetos baixados.</li>
</ul>
<h2>4. O app para o computador</h2>
${appTerms.pt(n, host)}
<h2>5. Como o projeto se mantém</h2>
<p>O catálogo é grátis e não tem anúncios. ${funding.pt(names)} Nada disso muda a ordem da vitrine. Os detalhes estão na <a href="${"/" + PAGES.transparencia.pt}">página de transparência</a>.</p>
${courses}
<h2>6. Uso ético</h2>
<p>Use os projetos de forma legal. Clonar a voz ou o rosto de alguém, só com autorização da pessoa. Baixe e use só conteúdo que você tem direito de usar. As ferramentas de engenharia reversa são para programas, apps, sites e aparelhos seus ou que você tem autorização para analisar, para segurança, estudo ou compatibilidade, nunca para piratear, burlar proteção contra cópia ou trapacear em jogos online.</p>
<h2>7. Marcas</h2>
<p>O ${n} não é afiliado à Anthropic. Claude e Claude Code são marcas da Anthropic. Os nomes dos projetos pertencem aos seus donos.</p>
<h2>8. Lei aplicável</h2>
<p>Estes termos seguem as leis do Brasil. Nada neles tira direitos que a lei garante a você, como os do Código de Defesa do Consumidor.</p>
<h2>8. Mudanças</h2>
<p>Estes termos podem mudar. A data no topo mostra a última atualização.</p>
<h2>9. Contato</h2>
<p>Responsável: ${responsibleParty(cfg, lang)}. Fale com a gente ${contactPhrase(cfg, lang, "em")}.</p>`;
  const titulo = lang === "en" ? "Terms of use" : "Termos de uso";
  const descricao = lang === "en" ? `Terms of use for ${cfg.marca.nome}.` : `Termos de uso do ${cfg.marca.nome}.`;
  return { titulo, descricao, corpo: renumber(body) };
}
