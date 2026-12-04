import { studentAreaOn, esc, individualNote, language, hasSale, supportNames, type LegalContext, type GeneratedPage } from './common'

// How the project sustains itself: donations and flagged affiliate links. No ads and no paid sponsorship.
export function transparencyPage(ctx: LegalContext): GeneratedPage {
  const { cfg } = ctx;
  const lang = language(ctx);
  const n = esc(cfg.marca.nome);
  const student = studentAreaOn(cfg);
  const sale = hasSale(ctx);
  // Donations: only the support channels turned on in `apoio`; with none, they are not open yet.
  const names = esc(supportNames(cfg, lang));
  // With no CNPJ the money goes to a private individual, and the GitHub organization is not a company (legal-pages R28).
  const who = individualNote(cfg, lang);
  if (lang === "en") {
    const corpo = `
<p>${n} is free, open source and ad-free. This page shows, with no fine print, where the money that keeps the project going comes from and what is never for sale.</p>
${who ? `<p>${who} ${names ? "Donations and affiliate commissions are received by this person, as an individual." : "Affiliate commissions are received by this person, as an individual."}</p>\n` : ""}<h2>Where the money comes from</h2>
<ul>
<li><b>Donations.</b> ${names ? `Through ${names}, on the <a href="/support?lang=en">support page</a>.` : `Donations are not open yet. When they open, the ways to support show on the <a href="/support?lang=en">support page</a>.`} Donations are voluntary gifts with nothing in return: they don't buy any product, support or priority, and donors don't get a better spot in the catalog.</li>
<li><b>Affiliate links.</b> When an app doesn't run on your computer, the website may suggest a graphics card rented by the hour or the part you're missing. These links are marked as affiliate links. Your price doesn't change.</li>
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
<li>Every affiliate link is marked as such, next to the link, on the website and in the desktop app.</li>
<li>Affiliate links only appear on the website and in the app, never in issues, discussions or comments.</li>
<li>An affiliate program is dropped if the product becomes unsafe or misleading.</li>
</ul>
<p class="muted">This page follows the guidelines of Conar, Brazil's advertising self-regulation council, which treats affiliate commissions as advertising.</p>`;
    return { titulo: "Transparency", descricao: `How ${cfg.marca.nome} is funded.`, corpo };
  }
  const corpo = `
<p>O ${n} é gratuito, de código aberto e sem anúncios. Esta página mostra, sem letra miúda, de onde vem o dinheiro que mantém o projeto e o que nunca está à venda.</p>
${who ? `<p>${who} ${names ? "As doações e as comissões de afiliado são recebidas por essa pessoa, como pessoa física." : "As comissões de afiliado são recebidas por essa pessoa, como pessoa física."}</p>\n` : ""}<h2>De onde vem o dinheiro</h2>
<ul>
<li><b>Doações.</b> ${names ? `Por ${names}, na <a href="/support">página de apoio</a>.` : `As doações ainda não estão abertas. Quando abrirem, as formas de apoiar aparecem na <a href="/support">página de apoio</a>.`} As doações são presentes voluntários, sem contrapartida: não compram produto, suporte nem prioridade, e quem doa não ganha posição na vitrine.</li>
<li><b>Links de afiliado.</b> Quando um programa não roda no seu computador, o site pode sugerir uma placa de vídeo alugada por hora ou a peça que falta. Esses links aparecem marcados como link de afiliado. O preço para você não muda.</li>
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
<li>Todo link de afiliado aparece marcado como tal, junto do link, no site e no app para o computador.</li>
<li>Link de afiliado só aparece no site e no app, nunca em issue, discussão ou comentário.</li>
<li>O programa sai do ar se o produto ficar inseguro ou enganoso.</li>
</ul>
<p class="muted">Esta página segue o guia do Conar, que trata comissão de afiliado como publicidade.</p>`;
  return { titulo: "Transparência", descricao: `Como o ${cfg.marca.nome} se mantém.`, corpo };
}
