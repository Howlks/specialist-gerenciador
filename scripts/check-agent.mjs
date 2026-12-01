#!/usr/bin/env node
// Checks the real install of Specialist Agent (the "Testar a instalação" Action runs this after the installer).
// Usage: node scripts/check-agent.mjs [--removido] [--node=sistema|proprio]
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
const ROOT = join(HOME, ".specialist-agent");
console.log(`pasta do agente: ${ROOT}`);
const os = process.platform === "win32" ? "win" : process.platform === "darwin" ? "mac" : "linux";
let failures = 0;
const ok = (cond, msg) => {
  console.log(`${cond ? "✓" : "✗"} ${msg}`);
  if (!cond) failures++;
};

const appData = process.env.APPDATA || join(HOME, "AppData", "Roaming");
const shortcuts = {
  win: [join(appData, "Microsoft", "Windows", "Start Menu", "Programs", "Specialist Agent.lnk"), join(appData, "Microsoft", "Windows", "Start Menu", "Programs", "Startup", "Specialist Agent (agente).lnk"), join(ROOT, "bin", "specialist-agent.cmd")],
  mac: [join(HOME, "Applications", "Specialist Agent.app", "Contents", "MacOS", "specialist-agent"), join(HOME, "Applications", "Specialist Agent.app", "Contents", "Info.plist"), join(HOME, "Library", "LaunchAgents", "br.com.specialistagent.agente.plist"), join(HOME, ".local", "bin", "specialist-agent")],
  linux: [join(HOME, ".local", "share", "applications", "specialist-agent.desktop"), join(HOME, ".config", "autostart", "specialist-agent-agente.desktop"), join(HOME, ".local", "bin", "specialist-agent")],
}[os];

const fetchUrl = async (url, init = {}) => {
  try {
    return await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(5000), ...init });
  } catch {
    return null;
  }
};

/** fetch does not allow changing the Host: here it goes through Node's http, as a DNS rebinding attack would. */
const statusWithHost = (port, host) =>
  new Promise((end) => {
    const r = request({ host: "127.0.0.1", port: port, path: "/saude", headers: { host } }, (res) => {
      res.resume();
      end(res.statusCode);
    });
    r.on("error", () => end(0));
    r.setTimeout(5000, () => r.destroy());
    r.end();
  });

function uninstallKey() {
  try {
    execFileSync("reg", ["query", "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\SpecialistAgent", "/v", "DisplayName"], { stdio: "pipe" });
    return true;
  } catch {
    return false;
  }
}

if (process.argv.includes("--removido")) {
  ok(!existsSync(join(ROOT, "agente")), "a pasta do agente saiu");
  for (const a of shortcuts) ok(!existsSync(a), `saiu: ${a}`);
  if (os === "win") ok(!uninstallKey(), "saiu de Configurações > Aplicativos");
  ok(!(await fetchUrl("http://127.0.0.1:47821/saude")), "a porta 47821 fechou");
  process.exit(failures ? 1 : 0);
}

const state = JSON.parse(readFileSync(join(ROOT, "agente.json"), "utf8"));
const version = JSON.parse(readFileSync(join(ROOT, "agente", "atual.json"), "utf8")).versao;
const base = `http://127.0.0.1:${state.porta}`;
const auth = { authorization: `Bearer ${state.token}`, "content-type": "application/json" };

ok(typeof state.token === "string" && state.token.length >= 43, "código secreto de 256 bits guardado em agente.json");
if (os !== "win") ok((Number(execFileSync("stat", os === "mac" ? ["-f", "%Lp", join(ROOT, "agente.json")] : ["-c", "%a", join(ROOT, "agente.json")]).toString().trim()) || 0) === 600, "agente.json só o usuário lê (600)");
const health = await fetchUrl(`${base}/saude`);
const s = health && (await health.json());
ok(s?.app === "specialist-agent" && s.versao === version, `agente no ar na versão ${version}`);

/** The executable of the agent process (the pid comes from /saude), with the links resolved. */
function executable(pid) {
  if (!Number.isInteger(pid)) return "";
  try {
    if (os === "linux") return readlinkSync(`/proc/${pid}/exe`);
    if (os === "mac") return realpathSync(execFileSync("ps", ["-o", "comm=", "-p", String(pid)]).toString().trim());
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
const equal = (a, b) => (os === "win" ? a.toLowerCase() === b.toLowerCase() : a === b);
const inside = (p, folder) => equal(p.slice(0, folder.length + 1), folder + sep);
const expectedNode = (process.argv.find((a) => a.startsWith("--node=")) || "").slice("--node=".length);
if (expectedNode) {
  const nodeFolder = join(ROOT, "node");
  const own = join(nodeFolder, os === "win" ? "node.exe" : join("bin", "node"));
  const exe = executable(s?.pid);
  if (expectedNode === "proprio") {
    ok(existsSync(own), `o instalador baixou o Node próprio (${own})`);
    ok(!!exe && equal(exe, real(own)), `o agente no ar usa o Node próprio (${exe || "não achei o processo"})`);
    const command = os === "win" ? join(ROOT, "bin", "specialist-agent.cmd") : join(HOME, ".local", "bin", "specialist-agent");
    const text = existsSync(command) ? readFileSync(command, "utf8") : "";
    const nodeInCommand = join(".specialist-agent", "node", os === "win" ? "node.exe" : join("bin", "node"));
    ok(text.includes(nodeInCommand), `o comando no terminal usa o Node próprio (${command})`);
  } else {
    ok(!existsSync(nodeFolder), "o instalador aceitou o Node do sistema (não baixou o próprio)");
    ok(!!exe && !inside(exe, real(ROOT)) && !inside(exe, ROOT), `o agente no ar usa o Node do sistema (${exe || "não achei o processo"})`);
  }
}

const page = await fetchUrl(`${base}/`);
ok(page?.status === 200 && (await page.text()).includes('id="root"'), "serve a janela do gerenciador");
ok(/frame-ancestors 'none'/.test(page?.headers.get("content-security-policy") || ""), "a janela não pode ficar dentro de outro site");
ok((await fetchUrl(`${base}/manifest.webmanifest`))?.status === 200, "manifesto para instalar como app");

ok((await fetchUrl(`${base}/api/chamar/boot`, { method: "POST", headers: { "content-type": "application/json" }, body: "[]" }))?.status === 401, "API sem o código: recusada");
ok((await fetchUrl(`${base}/api/chamar/boot`, { method: "POST", headers: { ...auth, origin: "https://evil.example" }, body: "[]" }))?.status === 403, "API chamada por outro site: recusada");
ok((await statusWithHost(state.porta, "evil.example")) === 421, "Host de fora (DNS rebinding): recusado");
const boot = await fetchUrl(`${base}/api/chamar/boot`, { method: "POST", headers: auth, body: "[]" });
const b = boot && (await boot.json());
ok(b?.ok && b.valor.version === version && b.valor.catalog.itens.length > 50, "API com o código: responde (versão e catálogo)");

const entry = await fetchUrl(`${base}/api/entrada`, { method: "POST", headers: auth, body: "{}" });
const { codigo } = (entry && (await entry.json())) || {};
const entered = await fetchUrl(`${base}/entrar?c=${codigo}&ir=%2F`);
ok(entered?.status === 302 && /HttpOnly; SameSite=Strict/.test(entered.headers.get("set-cookie") || ""), "código de entrada abre a sessão (cookie HttpOnly, SameSite=Strict)");
ok((await fetchUrl(`${base}/entrar?c=${codigo}`))?.status === 403, "o código de entrada vale uma vez só");
const cookie = (entered?.headers.get("set-cookie") || "").split(";")[0];
ok(!cookie.includes(state.token), "o cookie da janela não é o código secreto");
// The cookie only works for whoever says it comes from the window itself (Origin of this address): the browser sends this on its own, Node's fetch does not.
const fromWindow = { "content-type": "application/json", cookie, origin: base };
ok((await fetchUrl(`${base}/api/chamar/install`, { method: "POST", headers: { "content-type": "application/json", cookie }, body: JSON.stringify([["context7"]]) }))?.status === 401, "o cookie repetido sem Origin (fora da janela): recusado");
const cookieOnly = await fetchUrl(`${base}/api/chamar/install`, { method: "POST", headers: fromWindow, body: JSON.stringify([["context7"]]) });
ok(cookieOnly?.status === 403, "só com o cookie, instalar vira pedido para confirmar na janela (nada roda)");
ok((await fetchUrl(`${base}/api/entrada`, { method: "POST", headers: fromWindow, body: "{}" }))?.status === 403, "o cookie não abre janela nova");

const ips = Object.values(networkInterfaces()).flat().filter((i) => i && i.family === "IPv4" && !i.internal).map((i) => i.address);
for (const ip of ips.slice(0, 3)) ok(!(await fetchUrl(`http://${ip}:${state.porta}/saude`)), `não responde pela rede (${ip})`);

/**
 * On Windows, the shortcut must point to what exists: Node (TargetPath) and the loader (the first argument, in
 * quotes). The shortcut path goes through the environment and the answer comes back only in ASCII, so the accent does not depend on the code page.
 */
function shortcutPointsTo(lnk) {
  const ps = `$s = (New-Object -ComObject WScript.Shell).CreateShortcut($env:SA_ATALHO)
$c = if ($s.Arguments -match '^"([^"]+)"') { $Matches[1] } else { '' }
'alvo=' + [int]([bool]$s.TargetPath -and (Test-Path -LiteralPath $s.TargetPath)) + ' carregador=' + [int]([bool]$c -and (Test-Path -LiteralPath $c))`;
  try {
    return execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", ps], { env: { ...process.env, SA_ATALHO: lnk } }).toString().trim() === "alvo=1 carregador=1";
  } catch {
    return false;
  }
}

for (const a of shortcuts) ok(existsSync(a), `atalho ou início automático: ${a}`);
if (os === "win") for (const a of shortcuts.filter((x) => x.endsWith(".lnk") && existsSync(x))) ok(shortcutPointsTo(a), `o atalho aponta para o Node e o carregador que existem: ${a}`);
if (os === "win") ok(uninstallKey(), "aparece em Configurações > Aplicativos (para desinstalar)");
if (os === "mac") ok(existsSync(join(HOME, "Applications", "Specialist Agent.app", "Contents", "Resources", "icone.icns")), "ícone do app no Mac");

process.exit(failures ? 1 : 0);
