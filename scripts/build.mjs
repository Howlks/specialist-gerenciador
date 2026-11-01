#!/usr/bin/env node
// Gera o site estático em site/ e o catálogo do CLI em catalog/ a partir de data/.
// Uso:
//   node scripts/build.mjs             site completo (site/ e catalog/)
//   node scripts/build.mjs --artifact  uma página única em dist/artifact.html, para pré-visualizar no Claude
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { montarCatalogoPublico } from "./catalogo-publico.mjs";
import { validarCatalogo } from "./validar.mjs";
import { paginaPrivacidade, paginaTermos, paginaTransparencia } from "./paginas.mjs";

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

const publico = montarCatalogoPublico({ catalogo, estatisticas, config });
const dataBR = new Date(estatisticas.atualizadoEm + "T12:00:00Z").toLocaleDateString("pt-BR", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
// O app usa g = [estrelas, contribuidores, aceita apoio, licença, último push, criação]
const itensApp = publico.itens.map(({ gh, ...item }) => ({
  ...item,
  g: [gh.estrelas, gh.contribuidores, gh.apoio ? 1 : 0, gh.licenca, gh.push, gh.criado],
}));
// Só vai para o navegador o que a página usa
const { responsavel, ...configPublica } = config;
const marcaSVG = ler("src/marca.svg.txt");

const url = (config.marca.url || "").replace(/\/$/, "");
const links = modoArtefato
  ? { transparencia: "#como-funciona", termos: "#como-funciona", privacidade: "#como-funciona" }
  : { transparencia: "transparencia.html", termos: "termos.html", privacidade: "privacidade.html" };

let html = ler("src/app.html");
const trocas = {
  __ITENS__: jsonJS(itensApp),
  __PACOTES__: jsonJS(publico.pacotes),
  __CATEGORIAS__: jsonJS(publico.categorias),
  __TIPOS__: jsonJS(publico.tipos),
  __DATA__: jsonJS(dataBR),
  __CONFIG__: jsonJS(configPublica),
  __MARCA__: marcaSVG,
  __SLOGAN__: esc(config.marca.slogan),
  __LINK_TRANSPARENCIA__: links.transparencia,
  __LINK_TERMOS__: links.termos,
  __LINK_PRIVACIDADE__: links.privacidade,
};
for (const [marcador, valor] of Object.entries(trocas)) html = html.split(marcador).join(valor);
const sobrou = html.match(/__[A-Z]+(?:_[A-Z]+)*__/g);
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
const meta = [
  `<meta name="description" content="${esc(descricao)}">`,
  url ? `<link rel="canonical" href="${url}/">` : "",
  `<meta property="og:type" content="website">`,
  `<meta property="og:site_name" content="${esc(config.marca.nome)}">`,
  `<meta property="og:title" content="${esc(config.marca.nome)}">`,
  `<meta property="og:description" content="${esc(descricao)}">`,
  url ? `<meta property="og:url" content="${url}/">` : "",
  `<meta property="og:image" content="${imagem}">`,
  `<meta property="og:locale" content="pt_BR">`,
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
    inLanguage: "pt-BR",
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

const ctx = { cfg: config, atualizado: dataBR, marca: marcaSVG };
escrever("site/termos.html", paginaTermos(ctx));
escrever("site/privacidade.html", paginaPrivacidade(ctx));
escrever("site/transparencia.html", paginaTransparencia(ctx));

if (url) {
  escrever("site/robots.txt", `User-agent: *\nAllow: /\nSitemap: ${url}/sitemap.xml\n`);
  const paginas = ["", "transparencia.html", "termos.html", "privacidade.html"];
  escrever(
    "site/sitemap.xml",
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
      paginas.map((p) => `  <url><loc>${url}/${p}</loc><lastmod>${estatisticas.atualizadoEm}</lastmod></url>`).join("\n") +
      `\n</urlset>\n`,
  );
} else {
  escrever("site/robots.txt", "User-agent: *\nAllow: /\n");
}

console.log(
  `Site gerado em site/: ${publico.itens.length} projetos, ${publico.pacotes.length} packs, ` +
    `${(totalEstrelas / 1e6).toFixed(1)} mi de estrelas somadas, dados de ${dataBR}.`,
);
