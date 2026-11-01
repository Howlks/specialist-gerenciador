// Páginas institucionais do site: termos de uso, privacidade e transparência.
// São geradas a partir de data/config.json, então mudar o responsável, o e-mail
// ou o CNPJ lá atualiza as três páginas no próximo build.

const esc = (t) =>
  String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

function responsavel(cfg) {
  const r = cfg.responsavel || {};
  const partes = [esc(r.nome || "o responsável pelo projeto")];
  if (r.cnpj) partes.push("CNPJ " + esc(r.cnpj));
  return partes.join(", ");
}

function contato(cfg) {
  const email = cfg.responsavel?.email;
  return email ? `<a href="mailto:${esc(email)}">${esc(email)}</a>` : "pelos canais do projeto no GitHub";
}

function layout({ cfg, titulo, descricao, atualizado, corpo, marca }) {
  const nome = esc(cfg.marca.nome);
  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(titulo)} · ${nome}</title>
<meta name="description" content="${esc(descricao)}">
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
nav{display:flex;flex-wrap:wrap;gap:6px 16px}
.brand{display:flex;align-items:center;gap:9px;text-decoration:none;color:var(--ink);font:700 17px/1 var(--display)}
.brand b{color:var(--copper)}
.brand svg{width:28px;height:28px}
h1{font:700 clamp(26px,4vw,34px)/1.15 var(--display);letter-spacing:-.02em;margin:0 0 6px;text-wrap:balance}
h2{font:700 19px/1.3 var(--display);margin:30px 0 8px}
p,li{color:var(--ink)}
.muted{color:var(--muted);font-size:14px}
a{color:var(--copper)}
ul{padding-left:20px}
li{margin:4px 0}
nav a{font-size:14px}
footer{margin-top:40px;padding-top:16px;border-top:1px solid var(--line);color:var(--muted);font-size:13.5px}
</style>
</head>
<body>
<div class="wrap">
<header><a class="brand" href="./"><svg viewBox="5 10.9 54 54" aria-hidden="true">${marca}</svg><span>Specialist <b>Agent</b></span></a>
<nav><a href="termos.html">Termos</a><a href="privacidade.html">Privacidade</a><a href="transparencia.html">Transparência</a></nav></header>
<main>
<h1>${esc(titulo)}</h1>
<p class="muted">Atualizado em ${esc(atualizado)}.</p>
${corpo}
</main>
<footer>${nome} não é afiliado à Anthropic. Claude e Claude Code são marcas da Anthropic. Os projetos do catálogo pertencem aos seus autores.</footer>
</div>
</body>
</html>
`;
}

export function paginaTermos(ctx) {
  const { cfg } = ctx;
  const n = esc(cfg.marca.nome);
  const corpo = `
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
<h2>4. Como o projeto se mantém</h2>
<p>O catálogo é grátis. O projeto se mantém com apoios da comunidade, patrocínios identificados, links de afiliado sinalizados e uma versão Pro com conteúdo próprio. Nada disso muda a ordem da vitrine. Os detalhes estão na <a href="transparencia.html">página de transparência</a>.</p>
<h2>5. Uso ético</h2>
<p>Use os projetos de forma legal. Clonar a voz ou o rosto de alguém, só com autorização da pessoa. Baixe e use só conteúdo que você tem direito de usar.</p>
<h2>6. Marcas</h2>
<p>O ${n} não é afiliado à Anthropic. Claude e Claude Code são marcas da Anthropic. Os nomes dos projetos pertencem aos seus donos.</p>
<h2>7. Mudanças</h2>
<p>Estes termos podem mudar. A data no topo mostra a última atualização.</p>
<h2>8. Contato</h2>
<p>Responsável: ${responsavel(cfg)}. Fale com a gente em ${contato(cfg)}.</p>`;
  return layout({ ...ctx, titulo: "Termos de uso", descricao: `Termos de uso do ${cfg.marca.nome}.`, corpo });
}

export function paginaPrivacidade(ctx) {
  const { cfg } = ctx;
  const n = esc(cfg.marca.nome);
  const analytics = cfg.analytics
    ? `<p>Usamos estatísticas de visita sem cookies (${esc(cfg.analytics)}) para saber quantas pessoas usam o site e quais páginas mais abrem. Esses números não identificam você.</p>`
    : `<p>O site não usa ferramenta de estatística nem cookies de rastreamento.</p>`;
  const corpo = `
<p>Esta política explica, conforme a Lei Geral de Proteção de Dados (Lei 13.709/2018), quais dados o ${n} trata e por quê.</p>
<h2>1. Quem cuida dos dados</h2>
<p>${responsavel(cfg)}. Contato para assuntos de privacidade: ${contato(cfg)}.</p>
<h2>2. O que fica só no seu aparelho</h2>
<ul>
<li>O site não pede cadastro.</li>
<li>O seu setup, os filtros e a configuração do computador ficam guardados no seu navegador e não são enviados para nós.</li>
<li>A detecção da placa de vídeo usa uma informação que o próprio navegador fornece e também fica no aparelho.</li>
</ul>
<h2>3. Hospedagem e registros de acesso</h2>
<p>Como em qualquer site, o serviço de hospedagem pode registrar dados técnicos de acesso, como endereço IP, data, hora e navegador, para segurança e para cumprir a lei. Quando a lei exige, esses registros são guardados em sigilo pelo prazo legal (Marco Civil da Internet, art. 15).</p>
<h2>4. Estatísticas</h2>
${analytics}
<h2>5. Links externos e de afiliado</h2>
<p>O catálogo leva a sites de terceiros, como o GitHub. Alguns links são de afiliado e aparecem sinalizados. Ao clicar, o site de destino pode usar cookies próprios, conforme a política dele.</p>
<h2>6. Apoios</h2>
<p>Apoios pelo GitHub Sponsors são processados pelo GitHub, e pagamentos por Pix, pelo seu banco. Não recebemos dados de cartão. No Pix, vemos o nome de quem pagou, como em qualquer Pix.</p>
<h2>7. Seus direitos</h2>
<p>Você pode pedir acesso, correção ou exclusão de dados pessoais que tenhamos sobre você, entre outros direitos do art. 18 da LGPD, pelo contato acima. Também pode falar com a Autoridade Nacional de Proteção de Dados (ANPD).</p>
<h2>8. Crianças</h2>
<p>O site não é feito para crianças e não coleta dados delas de propósito.</p>
<h2>9. Mudanças</h2>
<p>Esta política pode mudar. A data no topo mostra a última atualização.</p>`;
  return layout({ ...ctx, titulo: "Política de privacidade", descricao: `Como o ${cfg.marca.nome} trata dados pessoais.`, corpo });
}

export function paginaTransparencia(ctx) {
  const { cfg } = ctx;
  const n = esc(cfg.marca.nome);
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
</ul>
<h2>O que nunca está à venda</h2>
<ul>
<li>A ordem da vitrine, as estrelas, os filtros e a checagem do PC.</li>
<li>A entrada de um projeto no catálogo, que segue critérios públicos, como ter 500 estrelas ou mais.</li>
<li>Os seus dados. O site não pede cadastro e não vende informação de ninguém.</li>
</ul>
<h2>Regras do patrocínio</h2>
<ul>
<li>Fica numa faixa própria, com o selo "Patrocinado", e nunca dentro da lista de projetos.</li>
<li>Tem contrato por escrito, com início e fim.</li>
<li>Sai do ar se o produto patrocinado ficar inseguro ou enganoso.</li>
</ul>
${anunciar}
<p class="muted">Esta página segue o guia do Conar, que trata comissão de afiliado como publicidade.</p>`;
  return layout({ ...ctx, titulo: "Transparência", descricao: `Como o ${cfg.marca.nome} se mantém.`, corpo });
}
