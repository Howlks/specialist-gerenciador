#!/usr/bin/env node
// Gera o site estático em site/ e o catálogo do CLI em catalog/ a partir de data/.
// Uso:
//   node scripts/build.mjs             site completo (site/ e catalog/)
//   node scripts/build.mjs --artifact  uma página única em dist/artifact.html, para pré-visualizar no Claude
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { montarCatalogoPublico } from "./catalogo-publico.mjs";
import { validarCatalogo } from "./validar.mjs";
import { PAGINAS, montarSecurityTxt, paginaPrivacidade, paginaSeguranca, paginaTermos, paginaTransparencia } from "./paginas.mjs";
import { montarFeedApp } from "./feed-app.mjs";
import { checarConfigCursos, montarCursosPublicos, validarCursos } from "./cursos.mjs";
import { SEG_IDS, TEXTOS } from "../src/textos.mjs";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const ler = (p) => readFileSync(join(RAIZ, p), "utf8");
const lerJSON = (p) => JSON.parse(ler(p));
const escrever = (p, conteudo) => {
  mkdirSync(dirname(join(RAIZ, p)), { recursive: true });
  writeFileSync(join(RAIZ, p), conteudo);
};
const esc = (t) =>
  String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
// JSON seguro dentro de <script>: impede que um texto feche a tag
const jsonJS = (v) => JSON.stringify(v).replace(/</g, "\\u003c");

const modoArtefato = process.argv.includes("--artifact");
const catalogo = lerJSON("data/catalogo.json");
const estatisticas = lerJSON("data/estatisticas.json");
const config = lerJSON("data/config.json");

const erros = validarCatalogo({ catalogo, estatisticas });
if (erros.length) {
  console.error(`Build parado: catálogo com ${erros.length} problema(s).\n- ` + erros.join("\n- "));
  process.exit(1);
}

// Cursos: o data/cursos.json é opcional. A configuração da área do aluno nunca pode levar a chave secreta.
const cursosDados = existsSync(join(RAIZ, "data/cursos.json")) ? lerJSON("data/cursos.json") : { versao: 1, cursos: [] };
const errosCursos = [...validarCursos(cursosDados), ...checarConfigCursos(config.cursos)];
if (errosCursos.length) {
  console.error(`Build parado: cursos com ${errosCursos.length} problema(s).\n- ` + errosCursos.join("\n- "));
  process.exit(1);
}
const cursosPublicos = montarCursosPublicos(cursosDados);

const publico = montarCatalogoPublico({ catalogo, estatisticas, config });
const dataEm = (locale) =>
  new Date(estatisticas.atualizadoEm + "T12:00:00Z").toLocaleDateString(locale, {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
const dataBR = dataEm("pt-BR");
const dataEN = dataEm("en-US");
// O app usa g = [estrelas, contribuidores, aceita apoio, licença, último push, criação]
const itensApp = publico.itens.map(({ gh, ...item }) => ({
  ...item,
  g: [gh.estrelas, gh.contribuidores, gh.apoio ? 1 : 0, gh.licenca, gh.push, gh.criado],
}));
// Só vai para o navegador o que a página usa
const { responsavel, ...configPublica } = config;
// Na prévia do Claude a área do aluno fica desligada: a página nunca fala com o Supabase.
if (modoArtefato) configPublica.cursos = { ...(config.cursos || {}), supabaseUrl: "", supabaseAnonKey: "" };
const marcaSVG = ler("src/marca.svg.txt");
// O mesmo cubo em partes, para a animação do logo: as faces caem e as faixas encaixam.
const partes = marcaSVG.match(/<polygon[^>]*\/>/g) || [];
if (partes.length !== 7) {
  console.error("src/marca.svg.txt precisa ter os 7 polígonos do cubo (topo, esquerda, direita e as duas faixas).");
  process.exit(1);
}
const cuboAnimado = `<g class="lg lg-t">${partes[0]}</g><g class="lg lg-l">${partes[1]}</g><g class="lg lg-r">${partes[2]}</g><g class="lg lg-b lg-b1">${partes[3]}${partes[4]}</g><g class="lg lg-b lg-b2">${partes[5]}${partes[6]}</g>`;

const url = (config.marca.url || "").replace(/\/$/, "");
const semHtml = (arquivo) => arquivo.replace(/\.html$/, "");
const linksLegais = (lang) =>
  modoArtefato
    ? { transparencia: "#como-funciona", termos: "#como-funciona", privacidade: "#como-funciona", seguranca: "#como-funciona" }
    : {
        transparencia: PAGINAS.transparencia[lang],
        termos: PAGINAS.termos[lang],
        privacidade: PAGINAS.privacidade[lang],
        seguranca: PAGINAS.seguranca[lang],
      };
const links = { pt: linksLegais("pt"), en: linksLegais("en") };

// Textos fixos do HTML: {{t:chave}} vira o texto em português e {{a:chave}} o mesmo texto pronto para atributo.
// No navegador, os elementos com data-t e data-ta trocam de idioma sem recarregar.
let html = ler("src/app.html").replace(/\{\{([ta]):([\w.-]+)\}\}/g, (_, tipo, chave) => {
  const par = TEXTOS[chave];
  if (!par) {
    console.error(`Texto sem chave no dicionário: ${chave}`);
    process.exit(1);
  }
  const pt = String(par[0]).replace(/\{date\}/g, dataBR);
  return tipo === "a" ? esc(pt) : pt;
});
const trocas = {
  __ITENS__: jsonJS(itensApp),
  __PACOTES__: jsonJS(publico.pacotes),
  __CATEGORIAS__: jsonJS(publico.categorias),
  __TIPOS__: jsonJS(publico.tipos),
  __AMBIENTES__: jsonJS(publico.ambientes),
  __PREREQ__: jsonJS(publico.prerequisitos),
  __PREREQ_INFO__: jsonJS(publico.prerequisitosInfo || {}),
  __TEMAS__: jsonJS(publico.temas),
  __EN__: jsonJS(publico.en),
  __TEXTOS__: jsonJS(TEXTOS),
  __LINKS__: jsonJS(links),
  __DATA_ISO__: jsonJS(estatisticas.atualizadoEm),
  __SITE__: jsonJS(url),
  __ARTEFATO__: modoArtefato ? "true" : "false",
  __CONFIG__: jsonJS(configPublica),
  __MARCA__: marcaSVG,
  __CUBO_ANIM__: cuboAnimado,
  __SLOGAN__: esc(config.marca.slogan),
  __LINK_TRANSPARENCIA__: links.pt.transparencia,
  __LINK_TERMOS__: links.pt.termos,
  __LINK_PRIVACIDADE__: links.pt.privacidade,
  __LINK_SEGURANCA__: links.pt.seguranca,
  __SEG_IDS__: jsonJS(SEG_IDS),
  __CURSOS__: jsonJS(cursosPublicos.cursos),
};
for (const [marcador, valor] of Object.entries(trocas)) html = html.split(marcador).join(valor);
const sobrou = html.match(/__[A-Z]+(?:_[A-Z]+)*__|\{\{[ta]:[\w.-]+\}\}/g);
if (sobrou) {
  console.error("Marcadores sem valor no template: " + [...new Set(sobrou)].join(", "));
  process.exit(1);
}

const descricao = config.marca.slogan;
const totalEstrelas = publico.itens.reduce((n, i) => n + (i.gh.estrelas || 0), 0);

if (modoArtefato) {
  html = html
    .replace("<!--META-->", "")
    .replace(
      "<!--FONTES-->",
      '<link rel="preconnect" href="https://fonts.googleapis.com">\n<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Figtree:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&family=Unbounded:wght@500;700&display=swap">',
    )
    .replace(
      "<!--LIBS-->",
      '<script src="https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js"></script>\n<script src="https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js"></script>',
    );
  escrever("dist/artifact.html", html);
  console.log(`Prévia gerada em dist/artifact.html (${publico.itens.length} projetos, ${publico.pacotes.length} packs).`);
  process.exit(0);
}

const imagem = url ? `${url}/og.png` : "og.png";
// O mesmo index.html serve os dois idiomas: ?lang=pt e ?lang=en fixam o idioma, e a raiz escolhe sozinha.
const meta = [
  `<meta name="description" content="${esc(descricao)}">`,
  url ? `<link rel="canonical" href="${url}/">` : "",
  url ? `<link rel="alternate" hreflang="pt-BR" href="${url}/?lang=pt">` : "",
  url ? `<link rel="alternate" hreflang="en" href="${url}/?lang=en">` : "",
  url ? `<link rel="alternate" hreflang="x-default" href="${url}/">` : "",
  `<meta property="og:type" content="website">`,
  `<meta property="og:site_name" content="${esc(config.marca.nome)}">`,
  `<meta property="og:title" content="${esc(config.marca.nome)}">`,
  `<meta property="og:description" content="${esc(descricao)}">`,
  url ? `<meta property="og:url" content="${url}/">` : "",
  `<meta property="og:image" content="${imagem}">`,
  `<meta property="og:locale" content="pt_BR">`,
  `<meta property="og:locale:alternate" content="en_US">`,
  `<meta name="twitter:card" content="summary_large_image">`,
  `<meta name="theme-color" content="#f3f3f0" media="(prefers-color-scheme: light)">`,
  `<meta name="theme-color" content="#121417" media="(prefers-color-scheme: dark)">`,
  `<link rel="icon" href="favicon.svg" type="image/svg+xml">`,
  `<link rel="apple-touch-icon" href="apple-touch-icon.png">`,
  `<script type="application/ld+json">${jsonJS({
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: config.marca.nome,
    description: descricao,
    url: url || undefined,
    applicationCategory: "DeveloperApplication",
    operatingSystem: "Windows, macOS, Linux",
    inLanguage: ["pt-BR", "en"],
    offers: { "@type": "Offer", price: "0", priceCurrency: "BRL" },
  })}</script>`,
]
  .filter(Boolean)
  .join("\n");

const corte = html.indexOf('<div class="notice gutter"');
if (corte < 0) throw new Error("Template sem o aviso do topo: não sei onde começa o corpo da página.");
const cabeca = html
  .slice(0, corte)
  .replace('<meta name="claude:viewport-fit-sides" content="cover">\n', "")
  .replace("<!--META-->", meta)
  .replace(
    "<!--FONTES-->",
    '<link rel="preload" href="fonts/unbounded-latin-700-normal.woff2" as="font" type="font/woff2" crossorigin>\n<link rel="preload" href="fonts/figtree-latin-400-normal.woff2" as="font" type="font/woff2" crossorigin>\n<link rel="stylesheet" href="fonts/fonts.css">',
  )
  .replace("<!--LIBS-->", '<script src="vendor/jszip.min.js" defer></script>\n<script src="vendor/qrcode.js" defer></script>');
const corpo = html.slice(corte);
const pagina = `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<style>:root{padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}body{margin:0}img{max-width:100%}[hidden]{display:none!important}</style>
${cabeca}</head>
<body>
${corpo}</body>
</html>
`;
escrever("site/index.html", pagina);

const catalogoJSON = JSON.stringify(publico, null, 1) + "\n";
escrever("site/catalog.json", catalogoJSON);
escrever("catalog/catalog.json", catalogoJSON);

// Feed do app para o computador: só dados públicos (veja scripts/feed-app.mjs)
escrever("site/app.json", JSON.stringify(montarFeedApp({ config }), null, 1) + "\n");

// Cursos públicos: títulos e vídeos de prévia. Aula paga e PDF ficam só na área do aluno.
escrever("site/cursos.json", JSON.stringify(cursosPublicos, null, 1) + "\n");

const geradores = { termos: paginaTermos, privacidade: paginaPrivacidade, transparencia: paginaTransparencia, seguranca: paginaSeguranca };
for (const lang of ["pt", "en"]) {
  const ctx = { cfg: config, lang, datas: { pt: dataBR, en: dataEN }, marca: marcaSVG, cursos: cursosPublicos.cursos };
  for (const [id, gerar] of Object.entries(geradores)) escrever(`site/${PAGINAS[id][lang]}`, gerar(ctx));
}

// Contato para quem achar um problema de segurança, no formato padrão (RFC 9116)
const securityTxt = montarSecurityTxt({ cfg: config });
if (securityTxt) escrever("site/.well-known/security.txt", securityTxt);

// GitHub Pages: sem Jekyll (senão a pasta .well-known some) e com o domínio próprio no CNAME
escrever("site/.nojekyll", "");
const host = (() => {
  try {
    return new URL(url).hostname;
  } catch {
    return "";
  }
})();
if (host && !/\.github\.io$/.test(host) && !/^(localhost|127\.0\.0\.1)$/.test(host)) escrever("site/CNAME", host + "\n");

if (url) {
  escrever("site/robots.txt", `User-agent: *\nAllow: /\nSitemap: ${url}/sitemap.xml\n`);
  // Cada endereço leva os outros idiomas como alternativos. As páginas legais usam o endereço sem .html.
  const grupos = [
    { x: "/", pt: "/?lang=pt", en: "/?lang=en", locs: ["/", "/?lang=pt", "/?lang=en"] },
    ...Object.values(PAGINAS).map((p) => {
      const pt = "/" + semHtml(p.pt);
      const en = "/" + semHtml(p.en);
      return { x: pt, pt, en, locs: [pt, en] };
    }),
  ];
  const entradas = grupos.flatMap((g) =>
    g.locs.map(
      (loc) =>
        `  <url><loc>${url}${loc}</loc><lastmod>${estatisticas.atualizadoEm}</lastmod>\n` +
        `    <xhtml:link rel="alternate" hreflang="pt-BR" href="${url}${g.pt}"/>\n` +
        `    <xhtml:link rel="alternate" hreflang="en" href="${url}${g.en}"/>\n` +
        `    <xhtml:link rel="alternate" hreflang="x-default" href="${url}${g.x}"/>\n` +
        `  </url>`,
    ),
  );
  escrever(
    "site/sitemap.xml",
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n` +
      entradas.join("\n") +
      `\n</urlset>\n`,
  );
} else {
  escrever("site/robots.txt", "User-agent: *\nAllow: /\n");
}

console.log(
  `Site gerado em site/: ${publico.itens.length} projetos, ${publico.pacotes.length} packs, ` +
    `${(totalEstrelas / 1e6).toFixed(1)} mi de estrelas somadas, dados de ${dataBR}.`,
);
