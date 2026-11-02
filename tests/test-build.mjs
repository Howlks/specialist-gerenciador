// Testes do site gerado: roda o build e confere as saídas e as funções principais do app.
// Uso: node tests/test-build.mjs
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
let falhas = 0;
let ok = 0;
const confere = (cond, nome) => {
  if (cond) ok++;
  else {
    falhas++;
    console.error("FALHOU: " + nome);
  }
};

execFileSync(process.execPath, [join(RAIZ, "scripts/build.mjs")], { stdio: "pipe" });

const ler = (p) => readFileSync(join(RAIZ, p), "utf8");
const html = ler("site/index.html");
const catalogo = JSON.parse(ler("data/catalogo.json"));
const config = JSON.parse(ler("data/config.json"));
const publico = JSON.parse(ler("site/catalog.json"));

confere(html.startsWith("<!doctype html>"), "index.html começa com doctype");
confere(!/__[A-Z]+(?:_[A-Z]+)*__/.test(html), "sem marcadores sobrando no index.html");
confere(!/sem fins lucrativos/i.test(html), "não fala mais em sem fins lucrativos");
confere(!/Plugaí|Plugai|PLUGAÍ|PLUGAI|Pacotaí|PlugPack/.test(html), "sem nomes antigos");
confere(html.includes("Specialist <b>Agent</b>"), "marca no topo");
confere(publico.itens.length === catalogo.itens.length, "catalog.json tem todos os itens");
confere(publico.pacotes.length === catalogo.pacotes.length, "catalog.json tem todos os packs");
confere(JSON.stringify(publico) === JSON.stringify(JSON.parse(ler("catalog/catalog.json"))), "catálogo do CLI igual ao do site");
for (const p of ["termos.html", "privacidade.html", "transparencia.html", "robots.txt", "favicon.svg", "og.png", "fonts/fonts.css", "vendor/jszip.min.js", "vendor/qrcode.js"]) {
  confere(existsSync(join(RAIZ, "site", p)), "existe site/" + p);
}
confere(ler("site/privacidade.html").includes(config.responsavel.nome), "privacidade mostra o responsável");
confere(!ler("site/termos.html").includes("sem fins lucrativos"), "termos sem sem fins lucrativos");

// Funções do app, rodando fora do navegador
const EXPORTA =
  "M,byId,PACKS,S,CFG,verdict,genWin,genMac,winLines,macLines,encodeSetup,decodeCode,pixPayload,crc16,resolved,setupMods," +
  "detectLang,setLang,t,tx,iname,TX,TEMAS,temaChips,packHTML,installList,instInfo,deepInstall,deepSetup,winMcp,readme,batText,bridgeAllowed,ARTIFACT";
const carregarApp = (pagina) => {
  const ini = pagina.indexOf('<script>\n"use strict";') + 8;
  const fim = pagina.indexOf("</script>", ini);
  return new Function(pagina.slice(ini, fim) + ";return {" + EXPORTA + "};")();
};
const app = carregarApp(html);
app.setLang("pt");

confere(app.crc16("00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913Fulano de Tal6008BRASILIA62070503***6304") === "1D3D", "CRC do Pix bate com o exemplo do Banco Central");
const pix = app.pixPayload({ chave: "teste@exemplo.com", nome: "Herbert Júlio", cidade: "Guapimirim" });
confere(pix.startsWith("000201") && pix.includes("br.gov.bcb.pix") && pix.includes("HERBERT JULIO") && /6304[0-9A-F]{4}$/.test(pix), "Pix copia e cola bem formado");
confere(app.crc16(pix.slice(0, -4)) === pix.slice(-4), "CRC do Pix gerado confere");

const codigo = app.encodeSetup(["ollama", "open-webui"]);
confere(codigo.startsWith("SA-"), "código do setup começa com SA-");
confere(JSON.stringify(app.decodeCode(codigo)) === JSON.stringify(["ollama", "open-webui"]), "código vai e volta");
const legado = "PLUG-" + Buffer.from("ollama").toString("base64").replace(/=+$/, "");
confere(app.decodeCode(legado)[0] === "ollama", "aceita código antigo PLUG-");

const todos = app.M.slice();
const win = app.genWin(todos);
const mac = app.genMac(todos);
confere(![...win].some((c) => c.charCodeAt(0) > 127), "script do Windows só com ASCII");
confere(![...mac].some((c) => c.charCodeAt(0) > 127), "script do Mac só com ASCII");
confere(win.includes('Join-Path $HOME "SpecialistAgent"') && mac.includes('BASE="$HOME/SpecialistAgent"'), "pasta SpecialistAgent nos scripts");
const mkt = win.split("\n").filter((l) => l.startsWith("claude plugin marketplace add"));
confere(mkt.length === new Set(mkt).size, "marketplace não repete no Windows");
confere(!mkt.some((l) => l.includes("LASTEXITCODE")), "marketplace já existente não conta como erro");
try {
  execFileSync("bash", ["-n"], { input: mac });
  confere(true, "script do Mac passa no bash -n");
} catch {
  confere(false, "script do Mac passa no bash -n");
}

app.S.pc = { os: "win", brand: "nvidia", vram: "8", ram: "16", gpu: "", note: "", src: "manual" };
confere(app.verdict(app.byId.framepack).k === "ok", "FramePack roda numa RTX de 8 GB");
confere(app.verdict(app.byId["ltx-desktop"]).k === "no", "LTX Desktop não roda numa placa de 8 GB");
confere(app.verdict(app.byId["terminal-browser"]).k === "no", "Terminal Browser não tem versão para Windows");
app.S.pc = { os: "mac", brand: "apple", vram: "", ram: "16", gpu: "", note: "", src: "manual" };
confere(app.verdict(app.byId.framepack).k === "no", "FramePack não tem versão para Mac");

// ===== Idioma: ?lang=, escolha salva e detecção automática (navegador ou fuso do Brasil) =====
const BR = ["America/Sao_Paulo", "America/Rio_Branco", "America/Manaus", "America/Cuiaba", "America/Campo_Grande", "America/Belem", "America/Fortaleza", "America/Recife", "America/Maceio", "America/Bahia", "America/Araguaina", "America/Santarem", "America/Porto_Velho", "America/Boa_Vista", "America/Eirunepe", "America/Noronha"];
const dl = app.detectLang;
confere(dl({ param: "en", saved: "pt", languages: ["pt-BR"], timeZone: "America/Sao_Paulo" }) === "en", "idioma: ?lang=en vence tudo");
confere(dl({ param: "pt-BR", saved: "en", languages: ["en-US"] }) === "pt", "idioma: ?lang=pt-BR vira pt");
confere(dl({ param: "fr", saved: "en", languages: ["pt-BR"] }) === "en", "idioma: ?lang inválido é ignorado e vale a escolha salva");
confere(dl({ saved: "pt", languages: ["en-US"], timeZone: "Europe/London" }) === "pt", "idioma: escolha salva vence a detecção");
confere(dl({ languages: ["en-US", "pt-BR"], timeZone: "America/New_York" }) === "pt", "idioma: qualquer idioma pt do navegador");
confere(dl({ languages: ["pt-PT"], timeZone: "Europe/Lisbon" }) === "pt", "idioma: português de Portugal também");
confere(BR.every((tz) => dl({ languages: ["en-US"], timeZone: tz }) === "pt"), "idioma: os 16 fusos do Brasil dão pt");
confere(dl({ languages: ["es-AR"], timeZone: "America/Argentina/Buenos_Aires" }) === "en", "idioma: fora do Brasil dá inglês");
confere(dl({ languages: ["en-GB"], timeZone: "Europe/London" }) === "en" && dl({}) === "en", "idioma: sem pistas dá inglês");

// ===== Dicionário e textos em inglês =====
const { TEXTOS } = await import(new URL("../src/textos.mjs", import.meta.url));
confere(Object.values(TEXTOS).every((v) => Array.isArray(v) && v.length === 2 && String(v[0]).trim() && String(v[1]).trim()), "dicionário: toda chave tem português e inglês");
confere(Object.entries(TEXTOS).filter(([k]) => /^(sw|bat|cmd)\./.test(k)).every(([, v]) => !/[^\x00-\x7f]/.test(v[1])), "dicionário: textos dos scripts em inglês só com ASCII");
const fonte = ler("src/app.html");
const usadas = new Set();
for (const re of [/\btn?\("([a-z]+\.[\w.]+)"/g, /data-t="([\w.]+)"/g, /\{\{[ta]:([\w.]+)\}\}/g]) for (const m of fonte.matchAll(re)) usadas.add(m[1]);
for (const m of fonte.matchAll(/data-ta="([^"]+)"/g)) m[1].split(";").forEach((p) => usadas.add(p.split(":")[1]));
const faltando = [...usadas].filter((k) => !k.endsWith(".") && !TEXTOS[k]);
confere(usadas.size > 300 && faltando.length === 0, "dicionário: toda chave usada no app existe" + (faltando.length ? " (faltam " + faltando.join(", ") + ")" : ""));
confere(JSON.stringify(app.TX) === JSON.stringify(TEXTOS), "o dicionário vai inteiro para a página");
app.setLang("en");
confere(app.t("app.get") === "Get the Specialist Agent app" && app.t("nav.setup") === "My setup", "inglês: textos da interface");
confere(app.t("pk.prog", { n: 3, tot: 4 }) === "3 of 4 installed", "inglês: troca {n} e {tot}");
const comEn = app.M.find((m) => m.en && m.en.what);
confere(comEn && app.tx(comEn, "what") === comEn.en.what, "inglês: texto do catálogo vem do campo en");
confere(app.tx({ what: "Só em português" }, "what") === "Só em português", "inglês: sem tradução cai para o português");
const nomeEn = app.M.find((m) => m.en && m.en.name);
confere(!nomeEn || app.iname(nomeEn) === nomeEn.en.name, "inglês: nome do item usa en.name quando existe");
const winEn = app.genWin(app.M.slice());
const macEn = app.genMac(app.M.slice());
confere(![...winEn].some((c) => c.charCodeAt(0) > 127) && ![...macEn].some((c) => c.charCodeAt(0) > 127), "inglês: scripts só com ASCII");
confere(winEn.includes("installer for Windows") && winEn.includes("==== Summary ====") && macEn.includes("installer for Mac"), "inglês: scripts traduzidos");
confere(app.batText().includes("install-windows.ps1") && app.readme([app.byId.ollama], []).startsWith("SPECIALIST AGENT - INSTALLER"), "inglês: .bat e LEIA-ME em inglês");
try {
  execFileSync("bash", ["-n"], { input: macEn });
  confere(true, "inglês: script do Mac passa no bash -n");
} catch {
  confere(false, "inglês: script do Mac passa no bash -n");
}
app.setLang("pt");
confere(app.t("nav.setup") === "Meu setup" && app.genWin([app.byId.ollama]).includes("instalador para Windows"), "volta para o português");
confere(!app.readme([app.byId.ollama], []).includes("PLUGA"), "LEIA-ME sem o nome antigo");

// ===== Conector MCP com npx no Windows: cmd /c na frente, igual ao CLI =====
confere(app.winMcp("claude mcp add --scope user playwright -- npx @playwright/mcp@latest") === "claude mcp add --scope user playwright -- cmd /c npx @playwright/mcp@latest", "winMcp põe cmd /c antes do npx");
confere(app.winMcp("claude mcp add --scope user blender -- uvx mcp-for-blender") === "claude mcp add --scope user blender -- uvx mcp-for-blender", "winMcp não mexe no que não é npx");
confere(app.winMcp("npx -y skills add x") === "npx -y skills add x", "winMcp só vale para claude mcp add");
const comNpx = app.M.filter((m) => (m.i.c || []).some((c) => /^claude mcp add .* -- npx /.test(c)));
const linhasWin = comNpx.flatMap((m) => app.winLines(m));
confere(comNpx.length > 0 && comNpx.every((m) => linhasWin.some((l) => l.includes(" -- cmd /c npx ") && l.includes(m.i.c.find((c) => / -- npx /.test(c)).split(" -- ")[0]))), "Windows: MCP com npx registrado com cmd /c");
confere(!comNpx.flatMap((m) => app.macLines(m)).some((l) => l.includes("cmd /c")), "Mac: MCP sem cmd /c");

// ===== Temas dos packs, marcas de instalado e setup sem o que já está instalado =====
const temas = [...new Set(catalogo.pacotes.map((p) => p.tema))];
const chips = app.temaChips();
confere(chips.includes('data-act="tema" data-v=""') && temas.every((id) => chips.includes('data-v="' + id + '"')), "chips de tema: Todos e cada tema");
confere(temas.every((id) => chips.includes('data-v="' + id + '"') && chips.split('data-v="' + id + '"')[1].includes('<span class="n">' + catalogo.pacotes.filter((p) => p.tema === id).length + "</span>")), "chips de tema com a contagem certa");
confere(html.includes('id="packChips"'), "a tela de packs tem lugar para os chips");
const pack = app.PACKS.find((p) => p.pitch && p.mods.length > 1);
app.S.have = [pack.mods[0]];
const card = app.packHTML(pack);
confere(card.includes('class="ttag"') && card.includes(pack.pitch), "card do pack mostra tema e pitch");
confere(card.includes("1 de " + pack.mods.length + " instalados") && card.includes('data-act="pack-miss"'), "card do pack mostra o progresso e o botão dos que faltam");
app.S.setup = [pack.mods[0], pack.mods[1]];
app.S.incl = false;
confere(app.installList().map((m) => m.id).join() === pack.mods[1], "setup pula o que já está instalado");
app.S.incl = true;
confere(app.installList().length === 2, "opção de incluir os instalados");
app.S.have = [];
app.S.setup = [];
app.S.incl = false;
confere(app.deepInstall(["a", "b"]) === "specialist-agent://install?ids=a,b", "link do app para instalar");
confere(/^specialist-agent:\/\/setup\/SA-[\w-]+$/.test(app.deepSetup(["ollama"])), "link do app para um setup");

// ===== Ponte com o app: desligada na prévia do Claude =====
confere(app.ARTIFACT === false, "site completo não é a prévia");
execFileSync(process.execPath, [join(RAIZ, "scripts/build.mjs"), "--artifact"], { stdio: "pipe" });
const previa = ler("dist/artifact.html");
const appPrevia = carregarApp(previa);
confere(appPrevia.ARTIFACT === true && appPrevia.bridgeAllowed() === false, "prévia do Claude nunca procura o app");
confere(!/__[A-Z]+(?:_[A-Z]+)*__|\{\{[ta]:/.test(previa), "prévia sem marcadores sobrando");

// ===== Feed do app (site/app.json) sem dados privados =====
const feed = JSON.parse(ler("site/app.json"));
confere(feed.versao === 1 && !isNaN(Date.parse(feed.geradoEm)), "app.json: versão e data");
confere(JSON.stringify(Object.keys(feed)) === JSON.stringify(["versao", "geradoEm", "app", "patrocinios", "afiliados", "pro", "apoio", "anuncieEmail"]), "app.json: só os campos combinados");
confere(feed.app.versao === config.app.versao && JSON.stringify(feed.app.downloads) === JSON.stringify(config.app.downloads), "app.json: versão e downloads do app");
confere(feed.afiliados.avisoEn === config.en.avisoAfiliado && typeof feed.apoio.temPix === "boolean", "app.json: aviso em inglês e Pix como sim ou não");
const textoFeed = ler("site/app.json");
confere(!textoFeed.includes("responsavel") && !textoFeed.includes(config.responsavel.nome) && !textoFeed.includes('"chave"') && !textoFeed.includes('"cnpj"'), "app.json: sem dados privados");
const { montarFeedApp } = await import(new URL("../scripts/feed-app.mjs", import.meta.url));
const falso = montarFeedApp({
  agora: new Date("2026-11-01T12:00:00Z"),
  config: {
    ...config,
    responsavel: { nome: "Pessoa Secreta", cnpj: "00.000.000/0001-00", email: "secreto@exemplo.com" },
    apoio: { githubSponsors: "fulano", pix: { chave: "chave-secreta", nome: "X", cidade: "Y" } },
    patrocinios: [
      { nome: "Ativo", url: "https://a.example", texto: "Oi", textoEn: "Hi", ate: "2026-12-31", contrato: "privado" },
      { nome: "Vencido", url: "https://b.example", texto: "Velho", ate: "2026-10-31" },
      { nome: "Sem data", url: "https://c.example" },
      { nome: "Sem link" },
    ],
  },
});
const textoFalso = JSON.stringify(falso);
confere(falso.patrocinios.map((p) => p.nome).join() === "Ativo,Sem data", "app.json: só patrocínios ativos");
confere(falso.patrocinios[0].textoEn === "Hi" && falso.patrocinios[0].ate === "2026-12-31" && !("contrato" in falso.patrocinios[0]), "app.json: campos do patrocínio");
confere(falso.apoio.temPix === true && !["Pessoa Secreta", "secreto@exemplo.com", "00.000.000/0001-00", "chave-secreta"].some((x) => textoFalso.includes(x)), "app.json: nunca leva responsável, e-mail, CNPJ ou chave Pix");

// ===== Páginas legais em inglês, hreflang e sitemap =====
for (const p of ["terms.html", "privacy.html", "transparency.html", "app.json"]) confere(existsSync(join(RAIZ, "site", p)), "existe site/" + p);
confere(ler("site/terms.html").includes('<html lang="en">') && ler("site/privacy.html").includes("Privacy policy"), "páginas legais em inglês");
confere(ler("site/termos.html").includes('href="terms.html"') && ler("site/terms.html").includes('href="termos.html"'), "páginas legais ligadas pelo idioma");
for (const p of ["privacidade.html", "privacy.html", "termos.html", "terms.html"]) {
  const pg = ler("site/" + p);
  confere(pg.includes("~/.claude/projects") && pg.includes("~/.claude.json") && pg.includes("127.0.0.1") && pg.includes("app.json") && /telemetr/.test(pg), p + " fala do app para o computador");
}
confere(ler("site/privacidade.html").includes('hreflang="en"') && ler("site/privacy.html").includes('hreflang="pt-BR"'), "páginas legais com hreflang");
confere(html.includes('hreflang="en" href="' + config.marca.url + '/?lang=en"') && html.includes('hreflang="pt-BR"') && html.includes('hreflang="x-default"'), "index com hreflang");
const sitemap = ler("site/sitemap.xml");
confere(["/terms", "/privacy", "/transparency", "/termos", "/?lang=en"].every((u) => sitemap.includes("<loc>" + config.marca.url + u + "</loc>")) && sitemap.includes('xmlns:xhtml="http://www.w3.org/1999/xhtml"'), "sitemap com as páginas em inglês e os alternativos");

console.log(`Build: ${ok} conferências ok, ${falhas} falha(s).`);
process.exit(falhas ? 1 : 0);
