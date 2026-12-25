import { aiSentence } from '@specialist-agent/core/ais'
import { appTerms } from './app'
import { PAGES, studentAreaOn, contactPhrase, esc, individualNote, isIndividual, language, renumber, responsibleParty, hasSale, siteHost, supportNames, type LegalContext, type GeneratedPage } from './common'
import { normalizeRepo } from '@/features/community/submit'

// Courses section in the terms: only shows when there is a course sale or the student area is turned on.
// The 7 days to withdraw (art. 49 of the CDC) only with a course for sale. A sale needs a CNPJ (legal-pages R28).
const termsCourses = {
  pt: (sale: boolean) => `
<h2>0. Cursos</h2>
<ul>
<li>Os cursos são feitos pelo responsável pelo projeto. Quando um curso é pago, a compra acontece numa plataforma de pagamento, que mostra o preço e as condições antes de você pagar.</li>
${sale ? "<li>Você tem 7 dias, contados da compra, para desistir e receber o dinheiro de volta, como garante o art. 49 do Código de Defesa do Consumidor. O pedido de reembolso é feito na própria plataforma onde você comprou.</li>\n" : ""}<li>O acesso às aulas e aos PDFs é pessoal. Não compartilhe os links nem os arquivos.</li>
</ul>`,
  en: (sale: boolean) => `
<h2>0. Courses</h2>
<ul>
<li>Courses are made by the project owner. When a course is paid, the purchase happens on a payment platform, which shows the price and conditions before you pay.</li>
${sale ? "<li>You have 7 days from the purchase to cancel and get your money back, as guaranteed by article 49 of Brazil's Consumer Protection Code. You request the refund on the platform where you bought the course.</li>\n" : ""}<li>Access to lessons and PDFs is personal. Don't share the links or the files.</li>
</ul>`,
};

// How the project is funded: names only the support channels turned on in `funding`.
const funding = {
  pt: (names: string) =>
    names
      ? `O projeto se mantém com doações (${esc(names)}) e, quando houver, com links de afiliado sinalizados.`
      : "O projeto se mantém com links de afiliado sinalizados. As doações ainda não estão abertas.",
  en: (names: string) =>
    names
      ? `The project is funded by donations (${esc(names)}) and, when there are any, by flagged affiliate links.`
      : "The project is funded by flagged affiliate links. Donations are not open yet.",
};

// Donations are gifts with nothing in return (legal-pages R28). With no CNPJ, they go to the private individual.
const donationRules = {
  pt: (individual: boolean) =>
    `<p>As doações são presentes voluntários${individual ? " para a pessoa física que mantém o projeto (item {{ref:contato}})" : ""}. Elas não compram produto, serviço, suporte, prioridade nem posição na vitrine, e não criam obrigação de entregar nada em troca. Se você mandou uma doação por engano ou com o valor errado, escreva para o contato do item {{ref:contato}} para combinar a devolução.</p>`,
  en: (individual: boolean) =>
    `<p>Donations are voluntary gifts${individual ? " to the private individual who keeps the project (section {{ref:contato}})" : ""}. They don't buy any product, service, support, priority or place in the catalog, and they create no duty to deliver anything in return. If you sent a donation by mistake or with the wrong amount, write to the contact in section {{ref:contato}} to arrange the refund.</p>`,
};

export function termsPage(ctx: LegalContext): GeneratedPage {
  const { cfg } = ctx;
  const lang = language(ctx);
  const n = esc(cfg.brand.name);
  const host = esc(siteHost(cfg));
  const repo = `https://github.com/${esc(normalizeRepo(cfg.community?.repository))}`;
  const sale = hasSale(ctx);
  const courses = studentAreaOn(cfg) || sale ? termsCourses[lang](sale) : "";
  const names = supportNames(cfg, lang);
  const who = individualNote(cfg, lang);
  const donations = names ? donationRules[lang](isIndividual(cfg)) : "";
  const body =
    lang === "en"
      ? `
<p>These terms apply to the ${n} website and tools. By using them, you agree to these terms.</p>
<h2>1. What ${n} is</h2>
<p>A free, open source tool that organizes public GitHub projects, such as plugins, skills, mods, connectors and AI apps, and makes it easier to install and manage their files on your computer.</p>
${who ? `<p>${who}</p>\n` : ""}<p>The code is open, under the MIT license, in the <a href="${repo}">project repository</a>. As the license itself says, the software is provided "as is", without warranty of any kind.</p>
<h2>2. Third-party projects</h2>
<ul>
<li>${n} does not own, author or maintain the listed projects. Each project belongs to its authors and follows its own license.</li>
<li>${n} does not host, modify or redistribute the code of these projects. Everything is downloaded straight from the original repository.</li>
<li>${n} has no control over these projects: it does not review their code, does not follow their changes and does not guarantee that they work, are safe or stay available. An update by the author can change anything at any time.</li>
<li>The catalog information, such as the description, requirements, license and stars, comes from public sources and may be wrong or out of date. When in doubt, the project's official repository prevails.</li>
<li>Some projects have licenses that forbid commercial use or set conditions. Check the license before using a project in paid work.</li>
<li>If you are the author of a listed project and want it removed from the catalog, or you think something on the website infringes a right of yours, write to the contact in section {{ref:contato}}. An author's removal request is granted without a reason.</li>
</ul>
<h2>3. The specialist's suggestions</h2>
<ul>
<li>The ${n} specialist suggests projects based on what is already on your computer, such as the system, the hardware and the installed programs, and on the public catalog data. This comparison is automatic and runs on your computer.</li>
<li>The suggestions are a starting point. They are not professional advice and do not guarantee that a project will work, run well or do what you need. The decision to install is always yours.</li>
<li>When you use the specialist inside an AI (${aiSentence('en')}, or any other), the answers are written by the AI, under the terms of whoever provides it. The AI can make mistakes.</li>
</ul>
<h2 id="responsabilidade">4. Installer and liability</h2>
<ul>
<li>The installer shows the commands before running them, and the desktop app asks for your confirmation before changing anything. Review what it will do and each project's page.</li>
<li>Back up your files and settings before installing or changing anything important.</li>
<li>You install and use everything at your own risk. The catalog relies on public signals, such as stars, which are not a security audit.</li>
<li>The seals and the security check are automatic, limited checks. They show what was analyzed; they do not guarantee that a project is safe or free of flaws.</li>
<li>${n} is provided as is, without warranty, to the extent the law allows. To the same extent, the people behind it are not liable for data loss, damage to your computer, costs, failures, downtime, misuse, license violations, third-party content or decisions made based on the suggestions, related to the downloaded projects or to the use of ${n}.</li>
</ul>
<h2>5. The desktop app</h2>
${appTerms.en(n, host)}
<h2>6. A free, volunteer service</h2>
<ul>
<li>The website, the desktop app and the terminal are free. They may change, go offline or be discontinued at any time, without notice.</li>
<li>Help in issues, discussions and e-mail is given in good faith, when possible, with no guaranteed deadline, except the deadlines the website promises in writing, such as those of the privacy policy and the security page.</li>
</ul>
<h2>7. How the project is funded</h2>
<p>The catalog is free and has no ads. ${funding.en(names)} None of this changes the catalog order. The details are on the <a href="${"/" + PAGES.transparency.en}">transparency page</a>.</p>
${donations}${courses}
<h2>8. Ethical use</h2>
<p>Use the projects legally. Clone someone's voice or face only with that person's permission. Download and use only content you have the right to use. Use the reverse engineering tools only on software, apps, sites and devices that are yours or that you are authorized to analyze, for security, study or interoperability, never to pirate software, get around copy protection or cheat in online games.</p>
<p>You are responsible for how you use the projects and ${n}, towards other people and under the laws that apply to you.</p>
<h2>9. Trademarks</h2>
<p>${n} is not affiliated with Anthropic. Claude and Claude Code are trademarks of Anthropic. ${n} is also not affiliated with or endorsed by the authors of the catalog projects. Project names belong to their owners.</p>
<h2>10. Applicable law</h2>
<p>These terms are governed by Brazilian law. Nothing in them takes away rights the law gives you, such as those in Brazil's Consumer Protection Code. If a part of these terms is held invalid, the rest still applies.</p>
<h2>11. Changes</h2>
<p>These terms may change. The date at the top shows the latest update.</p>
<h2 id="contato">12. Contact</h2>
<p>Responsible party: ${responsibleParty(cfg, lang)}. Contact us ${contactPhrase(cfg, lang, "at")}.</p>
<p class="muted">This is a translation of the Portuguese terms. If there is any difference between them, the Portuguese version prevails.</p>`
      : `
<p>Estes termos valem para o site e para as ferramentas do ${n}. Ao usar, você concorda com eles.</p>
<h2>1. O que é o ${n}</h2>
<p>Uma ferramenta gratuita e de código aberto que organiza projetos públicos do GitHub, como plugins, skills, mods, conectores e programas de IA, e facilita instalar e gerenciar os arquivos deles no seu computador.</p>
${who ? `<p>${who}</p>\n` : ""}<p>O código é aberto, sob a licença MIT, no <a href="${repo}">repositório do projeto</a>. Como diz a própria licença, o software é entregue "como está", sem garantia de nenhum tipo.</p>
<h2>2. Projetos de terceiros</h2>
<ul>
<li>O ${n} não é dono, autor nem mantenedor dos projetos listados. Cada projeto pertence aos seus autores e segue a própria licença.</li>
<li>O ${n} não hospeda, não modifica e não redistribui o código desses projetos. Tudo é baixado direto do repositório original.</li>
<li>O ${n} não controla esses projetos: não revisa o código deles, não acompanha as mudanças e não garante que funcionem, que sejam seguros ou que continuem disponíveis. Uma atualização do autor pode mudar tudo a qualquer momento.</li>
<li>As informações do catálogo, como descrição, requisitos, licença e estrelas, vêm de fontes públicas e podem estar erradas ou desatualizadas. Na dúvida, vale o que está no repositório oficial do projeto.</li>
<li>Alguns projetos têm licença que proíbe uso comercial ou exige condições. Confira a licença antes de usar em trabalho pago.</li>
<li>Se você é autor de um projeto listado e quer que ele saia do catálogo, ou acha que algo no site viola um direito seu, escreva para o contato do item {{ref:contato}}. O pedido de retirada feito pelo autor é atendido sem precisar de motivo.</li>
</ul>
<h2>3. As sugestões do especialista</h2>
<ul>
<li>O especialista do ${n} sugere projetos com base no que já existe no seu computador, como o sistema, as peças e os programas instalados, e nos dados públicos do catálogo. Essa comparação é automática e roda no seu computador.</li>
<li>As sugestões são um ponto de partida. Não são recomendação profissional nem garantia de que um projeto vai funcionar, rodar bem ou servir para o que você precisa. A decisão de instalar é sempre sua.</li>
<li>Quando você usa o especialista dentro de uma IA (${aiSentence('pt')}, ou qualquer outra), quem escreve as respostas é a IA, sob os termos de quem a fornece. A IA pode errar.</li>
</ul>
<h2 id="responsabilidade">4. Instalador e responsabilidade</h2>
<ul>
<li>O instalador mostra os comandos antes de rodar, e o app para o computador pede a sua confirmação antes de mudar alguma coisa. Confira o que ele vai fazer e a página de cada projeto.</li>
<li>Faça uma cópia de segurança dos seus arquivos e configurações antes de instalar ou mudar algo importante.</li>
<li>Você instala e usa por sua conta e risco. A vitrine usa sinais públicos, como estrelas, que não são auditoria de segurança.</li>
<li>Os selos e a verificação de segurança são checagens automáticas e limitadas. Eles mostram o que foi analisado, não garantem que um projeto é seguro nem livre de falhas.</li>
<li>O ${n} é oferecido como está, sem garantia, nos limites permitidos pela lei. Nesses mesmos limites, os responsáveis não respondem por perda de dados, danos ao computador, custos, falhas, indisponibilidade, uso indevido, violação de licenças, conteúdo de terceiros ou decisões tomadas com base nas sugestões, ligados aos projetos baixados ou ao uso do ${n}.</li>
</ul>
<h2>5. O app para o computador</h2>
${appTerms.pt(n, host)}
<h2>6. Serviço gratuito e voluntário</h2>
<ul>
<li>O site, o app para o computador e o terminal são gratuitos. Eles podem mudar, ficar fora do ar ou ser encerrados a qualquer momento, sem aviso.</li>
<li>A ajuda em issues, discussões e e-mail é dada por boa vontade, quando possível, sem prazo garantido, salvo os prazos que o site promete por escrito, como os da política de privacidade e da página de segurança.</li>
</ul>
<h2>7. Como o projeto se mantém</h2>
<p>O catálogo é grátis e não tem anúncios. ${funding.pt(names)} Nada disso muda a ordem da vitrine. Os detalhes estão na <a href="${"/" + PAGES.transparency.pt}">página de transparência</a>.</p>
${donations}${courses}
<h2>8. Uso ético</h2>
<p>Use os projetos de forma legal. Clonar a voz ou o rosto de alguém, só com autorização da pessoa. Baixe e use só conteúdo que você tem direito de usar. As ferramentas de engenharia reversa são para programas, apps, sites e aparelhos seus ou que você tem autorização para analisar, para segurança, estudo ou compatibilidade, nunca para piratear, burlar proteção contra cópia ou trapacear em jogos online.</p>
<p>Você responde pelo uso que faz dos projetos e do ${n}, diante de outras pessoas e das leis que valem para você.</p>
<h2>9. Marcas</h2>
<p>O ${n} não é afiliado à Anthropic. Claude e Claude Code são marcas da Anthropic. O ${n} também não é afiliado aos autores dos projetos do catálogo nem endossado por eles. Os nomes dos projetos pertencem aos seus donos.</p>
<h2>10. Lei aplicável</h2>
<p>Estes termos seguem as leis do Brasil. Nada neles tira direitos que a lei garante a você, como os do Código de Defesa do Consumidor. Se uma parte destes termos for considerada inválida, o restante continua valendo.</p>
<h2>11. Mudanças</h2>
<p>Estes termos podem mudar. A data no topo mostra a última atualização.</p>
<h2 id="contato">12. Contato</h2>
<p>Responsável: ${responsibleParty(cfg, lang)}. Fale com a gente ${contactPhrase(cfg, lang, "em")}.</p>`;
  const title = lang === "en" ? "Terms of use" : "Termos de uso";
  const description = lang === "en" ? `Terms of use for ${cfg.brand.name}: what the site and the manager do on your computer, who answers for each project of the catalog, and what donations are.` : `Termos de uso do ${cfg.brand.name}: o que o site e o gerenciador fazem no seu computador, quem responde por cada projeto do catálogo e o que são as doações.`;
  return { title, description, body: renumber(body) };
}
