import { alunoLigado, esc, idioma, temVenda, type ContextoLegal, type PaginaGerada } from './comum'

export function paginaTransparencia(ctx: ContextoLegal): PaginaGerada {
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
    return { titulo: "Transparency", descricao: `How ${cfg.marca.nome} is funded.`, corpo };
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
  return { titulo: "Transparência", descricao: `Como o ${cfg.marca.nome} se mantém.`, corpo };
}