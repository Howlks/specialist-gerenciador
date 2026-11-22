#!/usr/bin/env node
// Confere a instalação de verdade do Specialist Agent (a Action "Testar a instalação" roda isto depois do instalador).
// Uso: node scripts/conferir-agente.mjs [--removido]
//   sem opção: o agente está no ar só em 127.0.0.1, serve a janela com CSP, a API recusa quem não tem o código,
//              o código de entrada de uso único funciona, e os atalhos e o início automático existem;
//   --removido: depois do "agente remover --tudo", não sobrou agente, atalho, início automático nem porta aberta.
import { execFileSync } from "node:child_process";
import { request } from "node:http";
import { existsSync, readFileSync } from "node:fs";
import { homedir, networkInterfaces } from "node:os";
import { join } from "node:path";

const HOME = homedir();
const RAIZ = join(HOME, ".specialist-agent");
const so = process.platform === "win32" ? "win" : process.platform === "darwin" ? "mac" : "linux";
let falhas = 0;
const ok = (cond, msg) => {
  console.log(`${cond ? "✓" : "✗"} ${msg}`);
  if (!cond) falhas++;
};

const appData = process.env.APPDATA || join(HOME, "AppData", "Roaming");
const atalhos = {
  win: [join(appData, "Microsoft", "Windows", "Start Menu", "Programs", "Specialist Agent.lnk"), join(appData, "Microsoft", "Windows", "Start Menu", "Programs", "Startup", "Specialist Agent (agente).lnk"), join(RAIZ, "bin", "specialist-gerenciador.cmd")],
  mac: [join(HOME, "Applications", "Specialist Agent.app", "Contents", "MacOS", "specialist-agent"), join(HOME, "Applications", "Specialist Agent.app", "Contents", "Info.plist"), join(HOME, "Library", "LaunchAgents", "br.com.specialistagent.agente.plist"), join(HOME, ".local", "bin", "specialist-gerenciador")],
  linux: [join(HOME, ".local", "share", "applications", "specialist-agent.desktop"), join(HOME, ".config", "autostart", "specialist-agent-agente.desktop"), join(HOME, ".local", "bin", "specialist-gerenciador")],
}[so];

const pedir = async (url, init = {}) => {
  try {
    return await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(5000), ...init });
  } catch {
    return null;
  }
};

/** O fetch não deixa trocar o Host: aqui vai pelo http do Node, como faria um ataque de DNS rebinding. */
const statusComHost = (porta, host) =>
  new Promise((fim) => {
    const r = request({ host: "127.0.0.1", port: porta, path: "/saude", headers: { host } }, (res) => {
      res.resume();
      fim(res.statusCode);
    });
    r.on("error", () => fim(0));
    r.setTimeout(5000, () => r.destroy());
    r.end();
  });

function chaveDesinstalar() {
  try {
    execFileSync("reg", ["query", "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\SpecialistAgent", "/v", "DisplayName"], { stdio: "pipe" });
    return true;
  } catch {
    return false;
  }
}

if (process.argv.includes("--removido")) {
  ok(!existsSync(join(RAIZ, "agente")), "a pasta do agente saiu");
  for (const a of atalhos) ok(!existsSync(a), `saiu: ${a}`);
  if (so === "win") ok(!chaveDesinstalar(), "saiu de Configurações > Aplicativos");
  ok(!(await pedir("http://127.0.0.1:47821/saude")), "a porta 47821 fechou");
  process.exit(falhas ? 1 : 0);
}

const estado = JSON.parse(readFileSync(join(RAIZ, "agente.json"), "utf8"));
const versao = JSON.parse(readFileSync(join(RAIZ, "agente", "atual.json"), "utf8")).versao;
const base = `http://127.0.0.1:${estado.porta}`;
const auth = { authorization: `Bearer ${estado.token}`, "content-type": "application/json" };

ok(typeof estado.token === "string" && estado.token.length >= 43, "código secreto de 256 bits guardado em agente.json");
if (so !== "win") ok((Number(execFileSync("stat", so === "mac" ? ["-f", "%Lp", join(RAIZ, "agente.json")] : ["-c", "%a", join(RAIZ, "agente.json")]).toString().trim()) || 0) === 600, "agente.json só o usuário lê (600)");
const saude = await pedir(`${base}/saude`);
const s = saude && (await saude.json());
ok(s?.app === "specialist-agent" && s.versao === versao, `agente no ar na versão ${versao}`);

const pagina = await pedir(`${base}/`);
ok(pagina?.status === 200 && (await pagina.text()).includes('id="root"'), "serve a janela do gerenciador");
ok(/frame-ancestors 'none'/.test(pagina?.headers.get("content-security-policy") || ""), "a janela não pode ficar dentro de outro site");
ok((await pedir(`${base}/manifest.webmanifest`))?.status === 200, "manifesto para instalar como app");

ok((await pedir(`${base}/api/chamar/boot`, { method: "POST", headers: { "content-type": "application/json" }, body: "[]" }))?.status === 401, "API sem o código: recusada");
ok((await pedir(`${base}/api/chamar/boot`, { method: "POST", headers: { ...auth, origin: "https://evil.example" }, body: "[]" }))?.status === 403, "API chamada por outro site: recusada");
ok((await statusComHost(estado.porta, "evil.example")) === 421, "Host de fora (DNS rebinding): recusado");
const boot = await pedir(`${base}/api/chamar/boot`, { method: "POST", headers: auth, body: "[]" });
const b = boot && (await boot.json());
ok(b?.ok && b.valor.version === versao && b.valor.catalog.itens.length > 50, "API com o código: responde (versão e catálogo)");

const entrada = await pedir(`${base}/api/entrada`, { method: "POST", headers: auth, body: "{}" });
const { codigo } = (entrada && (await entrada.json())) || {};
const entrou = await pedir(`${base}/entrar?c=${codigo}&ir=%2F`);
ok(entrou?.status === 302 && /HttpOnly; SameSite=Strict/.test(entrou.headers.get("set-cookie") || ""), "código de entrada abre a sessão (cookie HttpOnly, SameSite=Strict)");
ok((await pedir(`${base}/entrar?c=${codigo}`))?.status === 403, "o código de entrada vale uma vez só");
const cookie = (entrou?.headers.get("set-cookie") || "").split(";")[0];
ok(!cookie.includes(estado.token), "o cookie da janela não é o código secreto");
// O cookie só vale para quem se diz da própria janela (Origin deste endereço): o navegador manda isso sozinho, o fetch do Node não.
const daJanela = { "content-type": "application/json", cookie, origin: base };
ok((await pedir(`${base}/api/chamar/install`, { method: "POST", headers: { "content-type": "application/json", cookie }, body: JSON.stringify([["context7"]]) }))?.status === 401, "o cookie repetido sem Origin (fora da janela): recusado");
const soCookie = await pedir(`${base}/api/chamar/install`, { method: "POST", headers: daJanela, body: JSON.stringify([["context7"]]) });
ok(soCookie?.status === 403, "só com o cookie, instalar vira pedido para confirmar na janela (nada roda)");
ok((await pedir(`${base}/api/entrada`, { method: "POST", headers: daJanela, body: "{}" }))?.status === 403, "o cookie não abre janela nova");

const ips = Object.values(networkInterfaces()).flat().filter((i) => i && i.family === "IPv4" && !i.internal).map((i) => i.address);
for (const ip of ips.slice(0, 3)) ok(!(await pedir(`http://${ip}:${estado.porta}/saude`)), `não responde pela rede (${ip})`);

for (const a of atalhos) ok(existsSync(a), `atalho ou início automático: ${a}`);
if (so === "win") ok(chaveDesinstalar(), "aparece em Configurações > Aplicativos (para desinstalar)");
if (so === "mac") ok(existsSync(join(HOME, "Applications", "Specialist Agent.app", "Contents", "Resources", "icone.icns")), "ícone do app no Mac");

process.exit(falhas ? 1 : 0);
