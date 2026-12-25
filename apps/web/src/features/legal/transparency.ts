import { studentAreaOn, esc, individualNote, language, hasSale, supportNames, type LegalContext, type GeneratedPage } from './common'

// How the project sustains itself: donations and flagged affiliate links. No ads and no paid sponsorship.
export function transparencyPage(ctx: LegalContext): GeneratedPage {
  const { cfg } = ctx;
  const lang = language(ctx);
  const n = esc(cfg.brand.name);
  const student = studentAreaOn(cfg);
  const sale = hasSale(ctx);
  // Donations: only the support channels turned on in `funding`; with none, they are not open yet.
  const names = esc(supportNames(cfg, lang));
  // With no CNPJ the money goes to a private individual, and the GitHub organization is not a company (legal-pages R28).
  const who = individualNote(cfg, lang);
  if (lang === "en") {
    const body = `
<p>${n} is free, open source and ad-free. This page shows, with no fine print, where the money that keeps the project going comes from and what is never for sale.</p>
${who ? `<p>${who} ${names ? "Donations and affiliate commissions are received by this person, as an individual." : "Affiliate commissions are received by this person, as an individual."}</p>\n` : ""}<h2>Where the money comes from</h2>
<ul>
<li><b>Donations.</b> ${names ? `Through ${names}, on the <a href="/support?lang=en">support page</a>.` : `Donations are not open yet. When they open, the ways to support show on the <a href="/support?lang=en">support page</a>.`} Donations are voluntary gifts with nothing in return: they don't buy any product, support or priority, and donors don't get a better spot in the catalog.</li>
<li><b>Affiliate links.</b> The website recommends a few services and parts, on the <a href="/recommended?lang=en">Recommended page</a> and on the projects and packs that need them. Some of these links may be affiliate links: if you buy, the company pays the project a commission. Your price doesn't change.</li>
${sale ? "<li><b>Courses.</b> Courses made by the project owner, with video lessons and PDFs. You have 7 days to cancel a purchase and get your money back.</li>\n" : ""}</ul>
<h2>No ads</h2>
<ul>
<li>The website, the desktop app and the terminal show no ads and no paid sponsorships.</li>
<li>Third-party projects are never sold. The catalog only points to their official repositories.</li>
</ul>
<h2>What is never for sale</h2>
<ul>
<li>The catalog order, the stars, the filters, the security check and the PC check.</li>
<li>A project's place in the catalog, which follows public criteria, such as having 500 stars or more.</li>
<li>Your data. The ${student ? "catalog" : "website"} doesn't ask you to sign up, the desktop app has no telemetry, and the project doesn't sell anyone's information.</li>
</ul>
<h2>Affiliate rules</h2>
<ul>
<li>Every affiliate link is marked as such, next to the link, on the website and in the desktop app. A recommendation with no mark is a plain link, and the project earns nothing from it.</li>
<li>Recommended products are in alphabetical order. A commission never changes the order, and we also recommend products that pay nothing.</li>
<li>Each product says who it is for and what to know before paying, and the free projects in the catalog that solve the same need come first.</li>
<li>The website doesn't record who clicks. After the click, the company's website knows you came from here, under its own privacy policy.</li>
<li>Affiliate links only appear on the website and in the app, never in issues, discussions or comments.</li>
<li>An affiliate program is dropped if the product becomes unsafe or misleading.</li>
</ul>
<p class="muted">This page follows the guidelines of Conar, Brazil's advertising self-regulation council, which treats affiliate commissions as advertising.</p>`;
    return { title: "Transparency", description: `How ${cfg.brand.name} is funded, who keeps it, how affiliate links work and why nobody pays for a place in the catalog.`, body };
  }
  const body = `
<p>O ${n} é gratuito, de código aberto e sem anúncios. Esta página mostra, sem letra miúda, de onde vem o dinheiro que mantém o projeto e o que nunca está à venda.</p>
${who ? `<p>${who} ${names ? "As doações e as comissões de afiliado são recebidas por essa pessoa, como pessoa física." : "As comissões de afiliado são recebidas por essa pessoa, como pessoa física."}</p>\n` : ""}<h2>De onde vem o dinheiro</h2>
<ul>
<li><b>Doações.</b> ${names ? `Por ${names}, na <a href="/pt/support">página de apoio</a>.` : `As doações ainda não estão abertas. Quando abrirem, as formas de apoiar aparecem na <a href="/pt/support">página de apoio</a>.`} As doações são presentes voluntários, sem contrapartida: não compram produto, suporte nem prioridade, e quem doa não ganha posição na vitrine.</li>
<li><b>Links de afiliado.</b> O site recomenda alguns serviços e peças, na página <a href="/pt/recommended">Recomendados</a> e nos projetos e packs que precisam deles. Alguns desses links podem ser de afiliado: se você comprar, a empresa paga uma comissão ao projeto. O preço para você não muda.</li>
${sale ? "<li><b>Cursos.</b> Cursos feitos pelo responsável pelo projeto, com aulas em vídeo e PDFs. Você tem 7 dias para desistir da compra e receber o dinheiro de volta.</li>\n" : ""}</ul>
<h2>Sem anúncios</h2>
<ul>
<li>O site, o app para o computador e o terminal não mostram anúncios nem patrocínio pago.</li>
<li>Projetos de terceiros nunca são vendidos. O catálogo só aponta para o repositório oficial de cada um.</li>
</ul>
<h2>O que nunca está à venda</h2>
<ul>
<li>A ordem da vitrine, as estrelas, os filtros, a verificação de segurança e a checagem do PC.</li>
<li>A entrada de um projeto no catálogo, que segue critérios públicos, como ter 500 estrelas ou mais.</li>
<li>Os seus dados. O ${student ? "catálogo" : "site"} não pede cadastro, o app para o computador não tem telemetria, e o projeto não vende informação de ninguém.</li>
</ul>
<h2>Regras dos links de afiliado</h2>
<ul>
<li>Todo link de afiliado aparece marcado como tal, junto do link, no site e no app para o computador. Recomendação sem marca é link comum, e o projeto não ganha nada com ela.</li>
<li>Os produtos recomendados ficam em ordem alfabética. Comissão nunca muda a ordem, e também recomendamos produtos que não pagam nada.</li>
<li>Cada produto diz para quem serve e o que saber antes de pagar, e os projetos gratuitos do catálogo que resolvem a mesma necessidade vêm primeiro.</li>
<li>O site não registra quem clica. Depois do clique, o site da empresa sabe que você veio daqui, conforme a política de privacidade dela.</li>
<li>Link de afiliado só aparece no site e no app, nunca em issue, discussão ou comentário.</li>
<li>O programa sai do ar se o produto ficar inseguro ou enganoso.</li>
</ul>
<p class="muted">Esta página segue o guia do Conar, que trata comissão de afiliado como publicidade.</p>`;
  return { title: "Transparência", description: `Como o ${cfg.brand.name} se mantém, quem cuida dele, como funcionam os links de afiliado e por que ninguém paga por um lugar no catálogo.`, body };
}
