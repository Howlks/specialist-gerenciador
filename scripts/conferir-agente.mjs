#!/usr/bin/env node
// Checks the real install of Specialist Agent (the "Testar a instalação" Action runs this after the installer).
// Usage: node scripts/conferir-agente.mjs [--removido] [--node=sistema|proprio]
//   no flag: the agent is running only on 127.0.0.1, serves the window with CSP, the API rejects whoever lacks the code,
//              the single-use entry code works, and the shortcuts and the autostart exist;
//   --node=proprio: the installer downloaded its own Node, and the running agent and the terminal command use it;
//   --node=sistema: the installer accepted the system Node (did not download another), and the running agent uses it;
//   --removido: after "agente remover --tudo", no agent, shortcut, autostart or open port is left.
import { execFileSync } from "node:child_process";
import { request } from "node:http";
import { existsSync, readFileSync, readlinkSync, realpathSync } from "node:fs";
import { homedir, networkInterfaces } from "node:os";
import { join, resolve, sep } from "node:path";

const HOME = homedir();
const RAIZ = join(HOME, ".specialist-agent");
console.log(`pasta do agente: ${RAIZ}`);
const so = process.platform === "win32" ? "win" : process.platform === "darwin" ? "mac" : "linux";
let falhas = 0;
const ok = (cond, msg) => {
  console.log(`${cond ? "✓" : "✗"} ${msg}`);
  if (!cond) falhas++;
};

const appData = process.env.APPDATA || join(HOME, "AppData", "Roaming");
const atalhos = {
  win: [join(appData, "Microsoft", "Windows", "Start Menu", "Programs", "Specialist Agent.lnk"), join(appData, "Microsoft", "Windows", "Start Menu", "Programs", "Startup", "Specialist Agent (agente).lnk"), join(RAIZ, "bin", "specialist-agent.cmd")],
  mac: [join(HOME, "Applications", "Specialist Agent.app", "Contents", "MacOS", "specialist-agent"), join(HOME, "Applications", "Specialist Agent.app", "Contents", "Info.plist"), join(HOME, "Library", "LaunchAgents", "br.com.specialistagent.agente.plist"), join(HOME, ".local", "bin", "specialist-agent")],
  linux: [join(HOME, ".local", "share", "applications", "specialist-agent.desktop"), join(HOME, ".config", "autostart", "specialist-agent-agente.desktop"), join(HOME, ".local", "bin", "specialist-agent")],
}[so];

const pedir = async (url, init = {}) => {
  try {
    return await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(5000), ...init });
  } catch {
    return null;
  }
};

/** fetch does not allow changing the Host: here it goes through Node's http, as a DNS rebinding attack would. */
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

/** The executable of the agent process (the pid comes from /saude), with the links resolved. */
function executavel(pid) {
  if (!Number.isInteger(pid)) return "";
  try {
    if (so === "linux") return readlinkSync(`/proc/${pid}/exe`);
    if (so === "mac") return realpathSync(execFileSync("ps", ["-o", "comm=", "-p", String(pid)]).toString().trim());
    const ps = `[Console]::OutputEncoding = [Text.Encoding]::UTF8; (Get-Process -Id ${pid}).Path`;
    return execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", ps]).toString().trim();
  } catch {
    return "";
  }
}
const real = (p) => {
  try {
    return realpathSync(p);
  } catch {
    return resolve(p);
  }
};
const igual = (a, b) => (so === "win" ? a.toLowerCase() === b.toLowerCase() : a === b);
const dentro = (p, pasta) => igual(p.slice(0, pasta.length + 1), pasta + sep);
const nodeEsperado = (process.argv.find((a) => a.startsWith("--node=")) || "").slice("--node=".length);
if (nodeEsperado) {
  const pastaNode = join(RAIZ, "node");
  const proprio = join(pastaNode, so === "win" ? "node.exe" : join("bin", "node"));
  const exe = executavel(s?.pid);
  if (nodeEsperado === "proprio") {
    ok(existsSync(proprio), `o instalador baixou o Node próprio (${proprio})`);
    ok(!!exe && igual(exe, real(proprio)), `o agente no ar usa o Node próprio (${exe || "não achei o processo"})`);
    const comando = so === "win" ? join(RAIZ, "bin", "specialist-agent.cmd") : join(HOME, ".local", "bin", "specialist-agent");
    const texto = existsSync(comando) ? readFileSync(comando, "utf8") : "";
    const nodeNoComando = join(".specialist-agent", "node", so === "win" ? "node.exe" : join("bin", "node"));
    ok(texto.includes(nodeNoComando), `o comando no terminal usa o Node próprio (${comando})`);
  } else {
    ok(!existsSync(pastaNode), "o instalador aceitou o Node do sistema (não baixou o próprio)");
    ok(!!exe && !dentro(exe, real(RAIZ)) && !dentro(exe, RAIZ), `o agente no ar usa o Node do sistema (${exe || "não achei o processo"})`);
  }
}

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
// The cookie only works for whoever says it comes from the window itself (Origin of this address): the browser sends this on its own, Node's fetch does not.
const daJanela = { "content-type": "application/json", cookie, origin: base };
ok((await pedir(`${base}/api/chamar/install`, { method: "POST", headers: { "content-type": "application/json", cookie }, body: JSON.stringify([["context7"]]) }))?.status === 401, "o cookie repetido sem Origin (fora da janela): recusado");
const soCookie = await pedir(`${base}/api/chamar/install`, { method: "POST", headers: daJanela, body: JSON.stringify([["context7"]]) });
ok(soCookie?.status === 403, "só com o cookie, instalar vira pedido para confirmar na janela (nada roda)");
ok((await pedir(`${base}/api/entrada`, { method: "POST", headers: daJanela, body: "{}" }))?.status === 403, "o cookie não abre janela nova");

const ips = Object.values(networkInterfaces()).flat().filter((i) => i && i.family === "IPv4" && !i.internal).map((i) => i.address);
for (const ip of ips.slice(0, 3)) ok(!(await pedir(`http://${ip}:${estado.porta}/saude`)), `não responde pela rede (${ip})`);

/**
 * On Windows, the shortcut must point to what exists: Node (TargetPath) and the loader (the first argument, in
 * quotes). The shortcut path goes through the environment and the answer comes back only in ASCII, so the accent does not depend on the code page.
 */
function atalhoAponta(lnk) {
  const ps = `$s = (New-Object -ComObject WScript.Shell).CreateShortcut($env:SA_ATALHO)
$c = if ($s.Arguments -match '^"([^"]+)"') { $Matches[1] } else { '' }
'alvo=' + [int]([bool]$s.TargetPath -and (Test-Path -LiteralPath $s.TargetPath)) + ' carregador=' + [int]([bool]$c -and (Test-Path -LiteralPath $c))`;
  try {
    return execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", ps], { env: { ...process.env, SA_ATALHO: lnk } }).toString().trim() === "alvo=1 carregador=1";
  } catch {
    return false;
  }
}

for (const a of atalhos) ok(existsSync(a), `atalho ou início automático: ${a}`);
if (so === "win") for (const a of atalhos.filter((x) => x.endsWith(".lnk") && existsSync(x))) ok(atalhoAponta(a), `o atalho aponta para o Node e o carregador que existem: ${a}`);
if (so === "win") ok(chaveDesinstalar(), "aparece em Configurações > Aplicativos (para desinstalar)");
if (so === "mac") ok(existsSync(join(HOME, "Applications", "Specialist Agent.app", "Contents", "Resources", "icone.icns")), "ícone do app no Mac");

process.exit(falhas ? 1 : 0);
