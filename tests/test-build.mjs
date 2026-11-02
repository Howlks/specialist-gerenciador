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
  "detectLang,setLang,t,tx,iname,TX,TEMAS,temaChips,packHTML,installList,instInfo,deepInstall,deepSetup,winMcp,readme,batText,bridgeAllowed,ARTIFACT," +
  "SEG_IDS,segNivel,segBadge,segHTML,trustHTML,acharPack,CURSOS,cursosListHTML,cursoPageHTML,cursoCardHTML,alunoHTML,AL," +
  "sbOn,sbSend,sbFetchAulas,sbFetchMatriculas,sbSignPdf,sbParseHash,sbGoogleUrl,ytId,progOf,isDone,toggleDone";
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
confere(JSON.stringify(Object.keys(feed)) === JSON.stringify(["versao", "geradoEm", "app", "patrocinios", "afiliados", "pro", "apoio", "anuncieEmail", "cursos"]), "app.json: só os campos combinados");
confere(feed.cursos === false, "app.json: aba de cursos escondida enquanto o config não liga");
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

// ===== Segurança: ids com texto nos dois idiomas, selo, gaveta e aviso nos packs =====
const { SEG_IDS } = await import(new URL("../src/textos.mjs", import.meta.url));
const CHECKS_SPEC = ["origem", "licenca", "manutencao", "popular", "comunidade", "oficial", "comandos", "conteudo"];
const ACHADOS_SPEC = ["script-internet", "sudo", "apaga-arquivos", "envia-dados", "credenciais", "injecao", "ofuscado", "hooks", "telemetria", "sem-licenca", "nao-comercial", "arquivado", "parado", "novo"];
const temPar = (k) => Array.isArray(TEXTOS[k]) && String(TEXTOS[k][0]).trim() && String(TEXTOS[k][1]).trim() && TEXTOS[k][0] !== TEXTOS[k][1];
confere(JSON.stringify(SEG_IDS.checks) === JSON.stringify(CHECKS_SPEC), "segurança: as 8 verificações, na ordem");
confere(ACHADOS_SPEC.every((id) => SEG_IDS.achados.includes(id)) && SEG_IDS.achados.length === ACHADOS_SPEC.length, "segurança: os 14 avisos");
const semTexto = [...SEG_IDS.checks.flatMap((id) => ["seg.c." + id, "seg.cd." + id]), ...SEG_IDS.achados.map((id) => "seg.f." + id), ...["ok", "atencao", "risco"].flatMap((k) => ["seg.b." + k, "seg.sum." + k])].filter((k) => !temPar(k));
confere(semTexto.length === 0, "segurança: toda verificação, aviso e selo tem português e inglês" + (semTexto.length ? " (faltam " + semTexto.join(", ") + ")" : ""));
if (existsSync(join(RAIZ, "scripts/seguranca-regras.mjs"))) {
  const { CHECKS } = await import(new URL("../scripts/seguranca-regras.mjs", import.meta.url));
  confere(JSON.stringify(CHECKS) === JSON.stringify(SEG_IDS.checks), "segurança: o site usa os mesmos ids da checagem");
}
confere(JSON.stringify(app.SEG_IDS) === JSON.stringify(SEG_IDS), "segurança: os ids vão para a página");
app.setLang("pt");
const comSeg = (seg) => Object.assign({}, app.byId.superpowers, { seg });
const checksOk = CHECKS_SPEC.map((id) => ({ id, ok: id === "oficial" ? null : true }));
confere(app.segBadge(comSeg({ nivel: "ok", verificadoEm: "2026-11-02", checks: checksOk, achados: [] })).includes('class="tag sg ok"') && app.segBadge(comSeg({ nivel: "ok" })).includes("Verificado"), "selo: verificado");
confere(app.segBadge(comSeg({ nivel: "atencao" })).includes("Revise antes") && app.segBadge(comSeg({ nivel: "risco" })).includes("Risco"), "selo: revise antes e risco");
confere(app.segNivel(comSeg({ nivel: "risco", revisado: { nivel: "ok", nota: "Engano" } })) === "ok" && app.segNivel(comSeg({ nivel: "ok", revisado: { nivel: "risco" } })) === "risco", "selo: a revisão da curadoria vence a checagem");
confere(app.segBadge(Object.assign({}, app.byId.superpowers, { seg: undefined })) === "" && app.segHTML(Object.assign({}, app.byId.superpowers, { seg: undefined })) === "", "selo: sem checagem, nada aparece");
const gaveta = app.segHTML(comSeg({ nivel: "ok", verificadoEm: "2026-11-02", commit: "2ce8aa15d05b", checks: [...checksOk.slice(0, 5), { id: "oficial", ok: false }, { id: "comandos", ok: true }, { id: "conteudo", ok: false }], achados: [{ id: "hooks", nivel: "info", arquivo: "hooks/hooks.json" }], revisado: { nivel: "ok", nota: "Nota em português", notaEn: "Note in English" } }));
confere(gaveta.includes("2 de novembro de 2026") && gaveta.includes("2ce8aa1") && gaveta.includes("Nota em português"), "gaveta: data, versão conferida e nota da curadoria");
confere(gaveta.includes("Bom saber") && !gaveta.includes("O que pede atenção") && gaveta.includes("<code>hooks/hooks.json</code>"), "gaveta: aviso info vira bom saber, com o arquivo");
confere((gaveta.match(/class="ck /g) || []).length === 8 && /class="ck na"[^>]*>(?:(?!<\/li>).)*Feito pela empresa/.test(gaveta) && /class="ck no"[^>]*>(?:(?!<\/li>).)*Código das skills/.test(gaveta), "gaveta: oficial nunca aparece como falha, conteúdo sim");
confere(app.segBadge(comSeg({ nivel: "ok", achados: [{ id: "hooks", nivel: "info" }, { id: "telemetria", nivel: "info" }] })).includes("sg ok"), "selo: aviso info não muda o selo");
const achadoAt = app.segHTML(comSeg({ nivel: "atencao", achados: [{ id: "script-internet", nivel: "atencao" }, { id: "sem-licenca", nivel: "info" }, { id: "novo-id", nivel: "atencao" }] }));
confere(achadoAt.includes("de um site que não é o do projeto") && achadoAt.includes("os termos da empresa") && achadoAt.includes("novo-id"), "gaveta: texto do aviso muda com o nível, e id desconhecido não quebra");
app.setLang("en");
const gavetaEn = app.segHTML(comSeg({ nivel: "atencao", verificadoEm: "2026-11-02", checks: checksOk, achados: [{ id: "credenciais", nivel: "atencao", arquivo: "run.sh" }], revisado: { nivel: "atencao", nota: "Nota", notaEn: "Note in English" } }));
confere(gavetaEn.includes("Checked on November 2, 2026") && gavetaEn.includes("Note in English") && gavetaEn.includes("What needs attention") && gavetaEn.includes("security.html"), "gaveta em inglês, com link para a página de segurança");
app.setLang("pt");
const packRisco = app.PACKS.find((p) => p.mods.length > 1);
const itemRisco = app.byId[packRisco.mods[0]];
const segAntes = itemRisco.seg;
itemRisco.seg = { nivel: "risco", verificadoEm: "2026-11-02", checks: checksOk, achados: [{ id: "envia-dados", nivel: "risco" }] };
confere(app.packHTML(packRisco).includes("Risco de segurança em") && app.packHTML(packRisco).includes('data-id="' + itemRisco.id + '"'), "pack com item de risco mostra o aviso");
confere(!app.acharPack(itemRisco.name).ids.includes(itemRisco.id), "ache o seu pack não sugere item com risco");
itemRisco.seg = Object.assign({}, itemRisco.seg, { revisado: { nivel: "ok", nota: "Falso positivo" } });
confere(!app.packHTML(packRisco).includes("Risco de segurança"), "pack sem aviso quando a curadoria tirou o risco");
itemRisco.seg = segAntes;
confere(app.M.filter((m) => m.seg).every((m) => app.segBadge(m).includes('class="tag sg ')), "todo item com checagem mostra o selo");
confere(app.trustHTML().includes("Por que confiar") && (app.trustHTML().match(/<li>/g) || []).length === 4 && app.trustHTML().includes('href="seguranca.html"'), "início: por que confiar, com 4 pontos e link");

// ===== Ache o seu pack: sem IA, só o catálogo, o pack certo primeiro =====
for (const pagina of [html, previa]) confere(!pagina.includes("window.claude"), "sem window.claude em " + (pagina === html ? "site/index.html" : "dist/artifact.html"));
confere(!/assist\.btnAi|assist\.noteAi|ai\.prompt|"sample"/.test(html), "sem textos e chamadas da IA no site");
const achar = (q) => app.acharPack(q).pack;
confere(achar("quero fazer jogos de Roblox") === "jogos-roblox" && achar("I want to make Roblox games") === "jogos-roblox", "ache o seu pack: Roblox");
confere(achar("criar jogos na Unity para celular") === "jogos-unity" && achar("make games with Godot") === "jogos-godot", "ache o seu pack: Unity e Godot");
confere(achar("dublar vídeos com a voz original") === "dublagem" && achar("IA grátis no meu PC, sem internet") === "ia-local", "ache o seu pack: dublagem e IA local");
const r1 = app.acharPack("quero fazer jogos de Roblox");
confere(r1.ids.length > 0 && !r1.ids.some((id) => app.PACKS.find((p) => p.id === "jogos-roblox").mods.includes(id)) && r1.ids.every((id) => app.byId[id]), "ache o seu pack: outros itens do catálogo, fora do pack");
confere(achar("engenharia reversa de um binário") === "reversa-pc" && achar("reverse engineering an APK") === "reversa-android", "ache o seu pack: engenharia reversa de programa e de APK");
confere(achar("quero entender como um app Android funciona") === "reversa-android" && achar("descobrir a API de um site") === "reversa-web", "ache o seu pack: app Android e API de site");
confere(achar("analisar firmware de roteador") === "reversa-firmware" && achar("quero aprender CTF") === "reversa-ctf", "ache o seu pack: firmware e CTF");
const r0 = app.acharPack("xyzzy qwerty");
confere(!r0.pack && r0.ids.length === 0, "ache o seu pack: sem resultado quando nada combina");

// ===== Cursos: ementa pública, só campos públicos no site =====
const { montarCursosPublicos, validarCursos, checarConfigCursos, idDoYouTube } = await import(new URL("../scripts/cursos.mjs", import.meta.url));
const cursosDados = JSON.parse(ler("data/cursos.json"));
const cursosSite = JSON.parse(ler("site/cursos.json"));
confere(validarCursos(cursosDados).length === 0 && cursosSite.cursos.length === cursosDados.cursos.length && cursosSite.cursos.length >= 2, "cursos: data/cursos.json válido e publicado");
confere(JSON.stringify(app.CURSOS) === JSON.stringify(cursosSite.cursos), "cursos: a página leva os mesmos cursos do site/cursos.json");
const CAMPOS_CURSO = ["id", "status", "titulo", "subtitulo", "nivel", "duracao", "preco", "checkout", "certificado", "gratis", "en", "modulos"];
const aulasSite = cursosSite.cursos.flatMap((c) => c.modulos.flatMap((m) => m.aulas));
confere(cursosSite.cursos.every((c) => Object.keys(c).every((k) => CAMPOS_CURSO.includes(k))) && aulasSite.every((a) => Object.keys(a).every((k) => ["titulo", "en", "duracao", "previa", "video"].includes(k))), "cursos: só campos públicos");
confere(aulasSite.every((a) => !a.video || a.previa === true) && !/"pdf"/.test(ler("site/cursos.json")) && !/"pdf"/.test(JSON.stringify(app.CURSOS)), "cursos: sem vídeo de aula paga e sem PDF no site");
const falsos = montarCursosPublicos({
  cursos: [
    {
      id: "teste", status: "aberto", titulo: "Curso", checkout: "http://inseguro.example", notaInterna: "segredo-interno",
      modulos: [{ titulo: "M1", aulas: [
        { titulo: "Paga", previa: false, video: "SECRETVID01", pdf: "teste/apostila.pdf" },
        { titulo: "Prévia", previa: true, video: "https://youtu.be/PREVIEW0001", pdf: "teste/previa.pdf" },
      ] }],
    },
  ],
});
const falsosTexto = JSON.stringify(falsos);
confere(!falsosTexto.includes("SECRETVID01") && !falsosTexto.includes("apostila.pdf") && !falsosTexto.includes("previa.pdf") && !falsosTexto.includes("segredo-interno"), "cursos: o build descarta vídeo pago, PDF e campos internos");
confere(falsos.cursos[0].modulos[0].aulas[1].video === "PREVIEW0001" && falsos.cursos[0].checkout === "", "cursos: prévia vira id do YouTube e link de compra sem https cai fora");
confere(validarCursos({ cursos: [{ id: "a", status: "talvez", titulo: "x", modulos: [] }, { id: "a", status: "aberto", titulo: "", modulos: [{ titulo: "m", aulas: [{ titulo: "", previa: true, video: "nada" }] }] }] }).length >= 5 && validarCursos({}).length === 1, "cursos: a validação acha os erros");
confere(idDoYouTube("dQw4w9WgXcQ") === "dQw4w9WgXcQ" && idDoYouTube("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10") === "dQw4w9WgXcQ" && idDoYouTube("https://youtube.com/shorts/dQw4w9WgXcQ") === "dQw4w9WgXcQ" && idDoYouTube("javascript:alert(1)") === "" && idDoYouTube("https://evil.example/dQw4w9WgXcQ") === "", "cursos: id do YouTube no build");
confere(app.ytId("https://youtu.be/dQw4w9WgXcQ") === "dQw4w9WgXcQ" && app.ytId("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ") === "dQw4w9WgXcQ" && app.ytId('x" onload="alert(1)') === "", "cursos: id do YouTube na página");
const jwtFalso = (role) => "x." + Buffer.from(JSON.stringify({ role })).toString("base64url") + ".y";
confere(checarConfigCursos({ supabaseUrl: "https://abc.supabase.co", supabaseAnonKey: jwtFalso("service_role") }).some((e) => e.includes("service_role")) && checarConfigCursos({ supabaseUrl: "https://abc.supabase.co", supabaseAnonKey: "sb_secret_abc" }).length > 0, "cursos: o build recusa a chave secreta");
confere(checarConfigCursos({ supabaseUrl: "https://abc.supabase.co", supabaseAnonKey: "sb_publishable_abc" }).length === 0 && checarConfigCursos({ supabaseUrl: "https://abc.supabase.co", supabaseAnonKey: jwtFalso("anon") }).length === 0 && checarConfigCursos(config.cursos).length === 0, "cursos: aceita a chave publishable ou anon, e o config atual");
confere(checarConfigCursos({ supabaseUrl: "https://abc.supabase.co/rest/v1", supabaseAnonKey: "sb_publishable_abc" }).length === 1 && checarConfigCursos({ listaEspera: "http://forms.example" }).length === 1, "cursos: endereço e lista de espera conferidos");
app.setLang("pt");
const lista = app.cursosListHTML();
confere(cursosDados.cursos.every((c) => lista.includes(c.titulo)) && lista.includes("Área do aluno") && lista.includes("Em breve"), "cursos: a lista mostra os cursos e a área do aluno");
const pagina1 = app.cursoPageHTML("zero-ao-deploy");
const c1 = cursosDados.cursos.find((c) => c.id === "zero-ao-deploy");
confere(c1.modulos.every((m) => pagina1.includes(m.titulo) && m.aulas.every((a) => pagina1.includes(a.titulo.replace(/&/g, "&amp;").replace(/'/g, "&#39;")))), "cursos: a página mostra todos os módulos e aulas");
confere(pagina1.includes("Ementa provisória") && pagina1.includes("Certificado") && (pagina1.match(/class="lock"/g) || []).length === 35, "cursos: aula fechada para quem não está matriculado");
confere(app.cursoPageHTML("nao-existe").includes("Não achamos esse curso"), "cursos: curso que não existe");
app.setLang("en");
confere(app.cursoPageHTML("zero-ao-deploy").includes(c1.en.titulo) && app.cursoPageHTML("zero-ao-deploy").includes("First steps on the computer") && app.cursosListHTML().includes("Student area"), "cursos em inglês");
app.setLang("pt");
app.toggleDone("zero-ao-deploy", "1.1");
confere(app.isDone("zero-ao-deploy", "1.1") && app.progOf(app.CURSOS.find((c) => c.id === "zero-ao-deploy")).n === 1, "cursos: aula concluída conta no progresso");
app.toggleDone("zero-ao-deploy", "1.1");

// ===== Área do aluno: link no e-mail, aulas e PDF pelo Supabase, só com fetch =====
const espiao = (respostas) => {
  const chamadas = [];
  const fila = respostas.slice();
  globalThis.fetch = async (url, opts = {}) => {
    chamadas.push({ url: String(url), method: opts.method || "GET", headers: opts.headers || {}, body: opts.body ? JSON.parse(opts.body) : undefined });
    const [status, corpo] = fila.length ? fila.shift() : [200, {}];
    return { ok: status >= 200 && status < 300, status, json: async () => corpo };
  };
  return chamadas;
};
const fetchOriginal = globalThis.fetch;
const cursosCfg = { ...app.CFG.cursos };
Object.assign(app.CFG.cursos, { supabaseUrl: "https://demo.supabase.co", supabaseAnonKey: "sb_publishable_demo" });
confere(app.sbOn() === true, "área do aluno: liga com o endereço e a chave publishable");
let chamadas = espiao([[200, {}]]);
const envio = await app.sbSend("aluna@exemplo.com", "https://specialistagent.com.br/#cursos/zero-ao-deploy");
confere(envio.ok && chamadas.length === 1 && chamadas[0].method === "POST" && chamadas[0].url === "https://demo.supabase.co/auth/v1/otp?redirect_to=" + encodeURIComponent("https://specialistagent.com.br/#cursos/zero-ao-deploy"), "área do aluno: pede o link mágico com volta para os cursos");
confere(chamadas[0].headers.apikey === "sb_publishable_demo" && chamadas[0].body.email === "aluna@exemplo.com" && chamadas[0].body.create_user === true && !chamadas[0].headers.Authorization, "área do aluno: o pedido do link leva só a chave publishable");
const agora = Math.floor(Date.now() / 1000);
app.AL.sess = { access_token: "tok1", refresh_token: "ref1", expires_at: agora + 3600 };
chamadas = espiao([[200, [{ modulo: 1, ordem: 1, titulo: "A", video: "dQw4w9WgXcQ", pdf: "zero-ao-deploy/a.pdf" }]]]);
const aulas = await app.sbFetchAulas("zero-ao-deploy");
confere(aulas.ok && aulas.rows.length === 1 && chamadas[0].url === "https://demo.supabase.co/rest/v1/aulas?curso=eq.zero-ao-deploy&select=modulo,ordem,titulo,video,pdf&order=modulo,ordem" && chamadas[0].headers.Authorization === "Bearer tok1" && chamadas[0].headers.apikey === "sb_publishable_demo", "área do aluno: busca as aulas com o token da aluna");
chamadas = espiao([[200, { signedURL: "/object/sign/cursos/zero-ao-deploy/aula%201.pdf?token=abc" }]]);
const pdf = await app.sbSignPdf("zero-ao-deploy/aula 1.pdf");
confere(pdf.ok && chamadas[0].method === "POST" && chamadas[0].url === "https://demo.supabase.co/storage/v1/object/sign/cursos/zero-ao-deploy/aula%201.pdf" && chamadas[0].body.expiresIn === 3600 && pdf.url === "https://demo.supabase.co/storage/v1/object/sign/cursos/zero-ao-deploy/aula%201.pdf?token=abc", "área do aluno: PDF por link assinado de 1 hora");
app.AL.sess = { access_token: "velho", refresh_token: "ref1", expires_at: agora - 10 };
chamadas = espiao([[200, { access_token: "novo", refresh_token: "ref2", expires_in: 3600 }], [200, [{ curso: "zero-ao-deploy" }]]]);
const mats = await app.sbFetchMatriculas();
confere(mats.ok && mats.cursos[0] === "zero-ao-deploy" && chamadas[0].url === "https://demo.supabase.co/auth/v1/token?grant_type=refresh_token" && chamadas[0].body.refresh_token === "ref1" && chamadas[1].headers.Authorization === "Bearer novo" && app.AL.sess.refresh_token === "ref2", "área do aluno: renova a sessão vencida antes de pedir");
app.AL.sess = { access_token: "tok1", refresh_token: "ref1", expires_at: agora + 3600 };
chamadas = espiao([[401, { code: "PGRST301" }], [400, { error: "invalid_grant" }]]);
const negado = await app.sbFetchAulas("zero-ao-deploy");
confere(!negado.ok && app.AL.sess === null && app.AL.msg === "al.sessionOver", "área do aluno: token recusado encerra a sessão com aviso");
app.AL.msg = "";
const volta = app.sbParseHash("#cursos/zero-ao-deploy#access_token=aaa.bbb.ccc&expires_at=2000000000&expires_in=3600&refresh_token=rrr&token_type=bearer&type=magiclink");
confere(volta && volta.rota === "cursos/zero-ao-deploy" && volta.sess.access_token === "aaa.bbb.ccc" && volta.sess.refresh_token === "rrr" && volta.sess.expires_at === 2000000000, "área do aluno: lê o token na volta do e-mail");
confere(app.sbParseHash("#error=access_denied&error_code=otp_expired&error_description=x").err === "otp_expired" && app.sbParseHash("#cursos") === null && app.sbParseHash("#access_token=a").rota === "cursos", "área do aluno: link vencido e endereço comum");
// Entrar com o Google: grátis, sem serviço de e-mail
app.AL.sess = null;
app.AL.sent = "";
Object.assign(app.CFG.cursos, { login: ["google"] });
const soGoogle = app.alunoHTML(null);
confere(soGoogle.includes("Entrar com Google") && soGoogle.includes("/auth/v1/authorize?provider=google") && !soGoogle.includes("alForm"), "área do aluno: só com o Google, mostra o botão e não o formulário de e-mail");
const locAntes = globalThis.location;
globalThis.location = { href: "https://specialistagent.com.br/?setup=SA-x#cursos" };
const urlGoogle = app.sbGoogleUrl();
globalThis.location = locAntes;
confere(urlGoogle.startsWith("https://demo.supabase.co/auth/v1/authorize?provider=google&redirect_to=") && decodeURIComponent(urlGoogle.split("redirect_to=")[1]) === "https://specialistagent.com.br/#cursos", "área do aluno: o Google volta para os cursos");
Object.assign(app.CFG.cursos, { login: ["google", "email"] });
const osDois = app.alunoHTML(null);
confere(osDois.includes("Entrar com Google") && osDois.includes("alForm") && osDois.includes("ou receba um link no e-mail"), "área do aluno: Google e e-mail juntos");
Object.assign(app.CFG.cursos, { login: ["email"] });
confere(!app.alunoHTML(null).includes("Entrar com Google") && app.alunoHTML(null).includes("alForm"), "área do aluno: só com e-mail, como antes");
delete app.CFG.cursos.login;
confere(checarConfigCursos({ login: ["google"] }).length === 0 && checarConfigCursos({ login: ["google", "email"] }).length === 0 && checarConfigCursos({ login: ["facebook"] }).length === 1 && checarConfigCursos({ login: [] }).length === 1, "cursos: login aceita só google e email");
Object.assign(app.CFG.cursos, cursosCfg);
app.AL.sess = null;
confere(app.sbOn() === false && app.alunoHTML(null).includes("Em breve") && !app.alunoHTML(null).includes("alForm"), "área do aluno: sem Supabase configurado, mostra em breve");

// A prévia do Claude nunca chama o Supabase, mesmo com endereço e chave
const previaCfg = { ...appPrevia.CFG.cursos };
confere(previaCfg.supabaseUrl === "" && previaCfg.supabaseAnonKey === "" && !/"supabaseUrl":"[^"]/.test(previa) && !/"supabaseAnonKey":"[^"]/.test(previa), "prévia: sem endereço nem chave do Supabase");
Object.assign(appPrevia.CFG.cursos, { supabaseUrl: "https://demo.supabase.co", supabaseAnonKey: "sb_publishable_demo" });
appPrevia.AL.sess = { access_token: "tok1", refresh_token: "ref1", expires_at: agora + 3600 };
chamadas = espiao([]);
const respostasPrevia = await Promise.all([appPrevia.sbSend("a@b.com", "x"), appPrevia.sbFetchAulas("zero-ao-deploy"), appPrevia.sbFetchMatriculas(), appPrevia.sbSignPdf("zero-ao-deploy/a.pdf")]);
confere(chamadas.length === 0 && respostasPrevia.every((r) => r.ok === false && r.code === "off") && appPrevia.sbOn() === false, "prévia: nenhuma chamada ao Supabase em tempo de execução");
confere(appPrevia.alunoHTML(null).includes("Nesta prévia o login fica desligado") && appPrevia.cursoPageHTML("zero-ao-deploy").includes("Primeiros passos no computador"), "prévia: cursos com ementa e aviso de login desligado");
Object.assign(appPrevia.CFG.cursos, previaCfg);
globalThis.fetch = fetchOriginal;

// ===== Páginas de segurança, sitemap e security.txt =====
const { montarSecurityTxt, paginaPrivacidade, paginaTermos } = await import(new URL("../scripts/paginas.mjs", import.meta.url));
for (const [p, lang] of [["seguranca.html", "pt"], ["security.html", "en"]]) {
  const pg = existsSync(join(RAIZ, "site", p)) ? ler("site/" + p) : "";
  const escHtml = (x) => String(x).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  confere(pg.includes(lang === "en" ? '<html lang="en">' : '<html lang="pt-BR">') && CHECKS_SPEC.every((id) => pg.includes(escHtml(TEXTOS["seg.c." + id][lang === "en" ? 1 : 0]))), "existe site/" + p + " com as 8 verificações");
  confere(pg.includes("mailto:" + config.responsavel.email) && pg.includes("72") && pg.includes(".well-known/security.txt") && pg.includes('hreflang="' + (lang === "en" ? "pt-BR" : "en") + '"'), p + ": contato, prazo, security.txt e o outro idioma");
}
confere(ler("site/termos.html").includes('href="seguranca.html"') && ler("site/terms.html").includes('href="security.html"'), "páginas legais levam à página de segurança");
confere(html.includes('data-link="seguranca" href="seguranca.html"'), "rodapé do site leva à página de segurança");
confere(["/seguranca", "/security"].every((u) => sitemap.includes("<loc>" + config.marca.url + u + "</loc>")) && sitemap.includes('hreflang="en" href="' + config.marca.url + '/security"'), "sitemap com a página de segurança e o alternativo");
const sec = existsSync(join(RAIZ, "site/.well-known/security.txt")) ? ler("site/.well-known/security.txt") : "";
const expira = Date.parse((sec.match(/^Expires: (.+)$/m) || [])[1]);
confere(sec.includes("Contact: mailto:" + config.responsavel.email + "\n") && expira > Date.now() && expira < Date.now() + 367 * 864e5, "security.txt com contato e validade no futuro (até um ano)");
confere(sec.includes("Preferred-Languages: pt, en\n") && sec.includes("Canonical: " + config.marca.url + "/.well-known/security.txt\n") && sec.includes("Policy: " + config.marca.url + "/seguranca\n"), "security.txt com idiomas, endereço canônico e política");
confere(montarSecurityTxt({ cfg: config, agora: new Date("2026-11-01T15:00:00Z") }).includes("Expires: 2027-11-01T00:00:00.000Z") && montarSecurityTxt({ cfg: { marca: { url: "https://x.example" } } }).startsWith("Contact: https://x.example/seguranca") && montarSecurityTxt({ cfg: { marca: {} } }) === "", "security.txt: um ano depois do build, e sem e-mail usa a página");

// Termos e privacidade: a seção dos cursos só entra quando há área do aluno ou venda
const ctxBase = { cfg: config, lang: "pt", datas: { pt: "1", en: "1" }, marca: "" };
const numeros = (pg) => [...pg.matchAll(/<h2>(\d+)\. /g)].map((m) => Number(m[1]));
const seguidos = (ns) => ns.every((n, i) => n === i + 1);
const privHoje = paginaPrivacidade(ctxBase);
confere(!privHoje.includes("<h2>8. Cursos") && privHoje.includes("O site não pede cadastro"), "privacidade sem área do aluno não muda");
const comAluno = { ...ctxBase, cfg: { ...config, cursos: { ...config.cursos, supabaseUrl: "https://abc.supabase.co" } } };
const privAluno = paginaPrivacidade(comAluno);
confere(privAluno.includes("<h2>8. Cursos</h2>") && privAluno.includes("Supabase") && privAluno.includes("veja o item 8") && seguidos(numeros(privAluno)) && numeros(privAluno).length === 11, "privacidade com área do aluno: seção 8 e numeração em ordem");
confere(seguidos(numeros(paginaPrivacidade({ ...comAluno, lang: "en" }))) && paginaPrivacidade({ ...comAluno, lang: "en" }).includes("<h2>8. Courses</h2>"), "privacidade em inglês com área do aluno");
const termosVenda = paginaTermos({ ...ctxBase, cursos: [{ id: "x", checkout: "https://pay.example", modulos: [] }] });
confere(termosVenda.includes("art. 49") && termosVenda.includes("<h2>6. Cursos</h2>") && seguidos(numeros(termosVenda)) && !paginaTermos(ctxBase).includes("art. 49"), "termos: 7 dias para desistir só quando há curso à venda");

console.log(`Build: ${ok} conferências ok, ${falhas} falha(s).`);
process.exit(falhas ? 1 : 0);
