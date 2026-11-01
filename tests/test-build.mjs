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
confere(!/Plugaí|Plugai|Pacotaí|PlugPack/.test(html), "sem nomes antigos");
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
const ini = html.indexOf('<script>\n"use strict";') + 8;
const fim = html.indexOf("</script>", ini);
const app = new Function(
  html.slice(ini, fim) +
    ";return {M,byId,PACKS,S,CFG,verdict,genWin,genMac,winLines,encodeSetup,decodeCode,pixPayload,crc16,resolved,setupMods};",
)();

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

console.log(`Build: ${ok} conferências ok, ${falhas} falha(s).`);
process.exit(falhas ? 1 : 0);
