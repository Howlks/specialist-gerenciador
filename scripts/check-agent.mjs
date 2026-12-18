#!/usr/bin/env node
// Checks the real install of Specialist Agent (the "Install test" Action runs this after the installer).
// Usage: node scripts/check-agent.mjs [--removido] [--node=sistema|proprio]
//   no flag: the agent is running only on 127.0.0.1, serves the window with CSP, the API rejects whoever lacks the code,
//              the single-use entry code works, and the shortcuts, the autostart, the specialist-agent:// links and
//              (Windows) the bin folder in the user PATH exist;
//   --node=proprio: the installer downloaded its own Node, and the running agent and the terminal command use it;
//   --node=sistema: the same, with a usable system Node on the PATH: the agent and the terminal command do not use it;
//   --removido: after "agent uninstall --all-data", the whole ~/.specialist-agent is gone, and no shortcut, autostart, link
//              registration, PATH entry or open port is left.
import { execFileSync } from "node:child_process";
import { request } from "node:http";
import { existsSync, readdirSync, readFileSync, readlinkSync, realpathSync } from "node:fs";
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
    const r = request({ host: "127.0.0.1", port: port, path: "/health", headers: { host } }, (res) => {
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

/**
 * Windows state outside the agent folder, read the same way configure writes it: the bin folder in the user PATH
 * (HKCU\Environment, raw value, entries compared expanded), the specialist-agent:// key with its "link "%1"" command, and
 * the desktop folder from GetFolderPath (it follows USERPROFILE and a redirected desktop). The desktop path comes back in
 * base64, so the accent does not depend on the code page.
 */
function windowsState() {
  const ps = `[Console]::OutputEncoding = New-Object Text.UTF8Encoding $false
$bin = $env:SA_BIN
$e = [Microsoft.Win32.Registry]::CurrentUser.OpenSubKey('Environment')
$p = if ($e) { [string]$e.GetValue('Path', '', [Microsoft.Win32.RegistryValueOptions]::DoNotExpandEnvironmentNames) } else { '' }
$naPath = @($p -split ';' | Where-Object { $_ -and ([Environment]::ExpandEnvironmentVariables($_).TrimEnd('\\') -ieq $bin.TrimEnd('\\')) }).Count -gt 0
$u = [Microsoft.Win32.Registry]::CurrentUser.OpenSubKey('Software\\Classes\\specialist-agent\\shell\\open\\command')
$cmd = if ($u) { [string]$u.GetValue('') } else { '' }
$proto = $null -ne [Microsoft.Win32.Registry]::CurrentUser.OpenSubKey('Software\\Classes\\specialist-agent')
$d = [Environment]::GetFolderPath('Desktop')
'path=' + [int]$naPath + ' protocolo=' + [int]$proto + ' link=' + [int]($cmd -like '*link "%1"') + ' desktop=' + [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($d))`;
  try {
    const out = execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", ps], { env: { ...process.env, SA_BIN: join(ROOT, "bin") } }).toString();
    const m = /path=(\d) protocolo=(\d) link=(\d) desktop=(\S*)/.exec(out);
    if (!m) return null;
    return { path: m[1] === "1", protocol: m[2] === "1", link: m[3] === "1", desktop: Buffer.from(m[4], "base64").toString("utf8") };
  } catch {
    return null;
  }
}

const win = os === "win" ? windowsState() : null;
if (os === "win") ok(!!win, "read the Windows user PATH, links key and desktop folder");
const desktopShortcut = win?.desktop ? join(win.desktop, "Specialist Agent.lnk") : null;
// What registerProtocol writes outside the registry: the .desktop that receives the links (Linux) and the app inside the agent folder (Mac).
const linkFiles = { win: [], mac: [join(ROOT, "agente", "Specialist Agent Link.app", "Contents", "Info.plist")], linux: [join(HOME, ".local", "share", "applications", "specialist-agent-link.desktop")] }[os];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Up to `max` paths left inside a folder (relative), for the failure message. */
function leftovers(dir, max = 40) {
  const out = [];
  const walk = (d) => {
    let names = [];
    try {
      names = readdirSync(d, { withFileTypes: true });
    } catch {
      return;
    }
    for (const n of names) {
      if (out.length >= max) return;
      const p = join(d, n.name);
      out.push(p.slice(dir.length + 1) + (n.isDirectory() ? sep : ""));
      if (n.isDirectory()) walk(p);
    }
  };
  walk(dir);
  return out;
}

if (process.argv.includes("--removido")) {
  // The uninstall returns once the agent's process has ended, and on Windows a separate cmd deletes the folder about 2 s later,
  // trying again for about 30 s while a file is in use (core/cli-open-and-agent.md R16, R28): wait a little longer than that.
  for (let i = 0; i < 40 && (existsSync(ROOT) || (await fetchUrl("http://127.0.0.1:47821/health"))); i++) await sleep(1000);
  ok(!existsSync(ROOT), "the whole ~/.specialist-agent is gone (agent, own Node, data and agente.json)");
  // --all-data already deleted the agent log: what is left (the file a process still holds) is the clue.
  if (existsSync(ROOT)) console.log(`  left in ${ROOT}:\n${leftovers(ROOT).map((p) => `    ${p}`).join("\n") || "    (empty)"}`);
  for (const a of [...shortcuts, ...linkFiles]) ok(!existsSync(a), `saiu: ${a}`);
  if (os === "win") {
    ok(!uninstallKey(), "saiu de Configurações > Aplicativos");
    if (desktopShortcut) ok(!existsSync(desktopShortcut), `gone: ${desktopShortcut}`);
    ok(!!win && !win.path, "the bin folder left the user PATH");
    ok(!!win && !win.protocol, "the specialist-agent:// links left the registry");
  }
  ok(!(await fetchUrl("http://127.0.0.1:47821/health")), "a porta 47821 fechou");
  process.exit(failures ? 1 : 0);
}

// What configure wrote: the desktop shortcut (Windows default) and the links only when the installation kept them.
const preferencesFile = join(ROOT, "agente", "preferencias.json");
let preferences = null;
try {
  preferences = JSON.parse(readFileSync(preferencesFile, "utf8"));
} catch {
  // checked just below
}
ok(!!preferences, "agente/preferencias.json keeps the install choices");
preferences ||= {};
if (os === "win" && preferences.desktop !== false) {
  ok(!!desktopShortcut, "found the desktop folder");
  if (desktopShortcut) shortcuts.push(desktopShortcut);
}
if (preferences.protocol !== false) {
  for (const f of linkFiles) ok(existsSync(f), `specialist-agent:// links registered: ${f}`);
  if (os === "win") ok(!!win && win.link, 'specialist-agent:// links registered in HKCU, with the link "%1" command');
}
if (os === "win") ok(!!win && win.path, `${join(ROOT, "bin")} is in the user PATH`);

const state = JSON.parse(readFileSync(join(ROOT, "agente.json"), "utf8"));
const version = JSON.parse(readFileSync(join(ROOT, "agente", "atual.json"), "utf8")).version;
const base = `http://127.0.0.1:${state.port}`;
const auth = { authorization: `Bearer ${state.token}`, "content-type": "application/json" };

ok(typeof state.token === "string" && state.token.length >= 43, "código secreto de 256 bits guardado em agente.json");
if (os !== "win") ok((Number(execFileSync("stat", os === "mac" ? ["-f", "%Lp", join(ROOT, "agente.json")] : ["-c", "%a", join(ROOT, "agente.json")]).toString().trim()) || 0) === 600, "agente.json só o usuário lê (600)");
const health = await fetchUrl(`${base}/health`);
const s = health && (await health.json());
ok(s?.app === "specialist-agent" && s.version === version, `agente no ar na versão ${version}`);

/** The executable of the agent process (the pid comes from /health), with the links resolved. */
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
  // The installer always uses its own Node (site/installers.md R3): both values check that, and "sistema" also checks
  // that the usable system Node on the PATH (the Node 24 running this script) was not used.
  ok(existsSync(own), `o instalador baixou o Node próprio (${own})`);
  ok(!!exe && equal(exe, real(own)), `o agente no ar usa o Node próprio (${exe || "não achei o processo"})`);
  const command = os === "win" ? join(ROOT, "bin", "specialist-agent.cmd") : join(HOME, ".local", "bin", "specialist-agent");
  const text = existsSync(command) ? readFileSync(command, "utf8") : "";
  const nodeInCommand = join(".specialist-agent", "node", os === "win" ? "node.exe" : join("bin", "node"));
  ok(text.includes(nodeInCommand), `o comando no terminal usa o Node próprio (${command})`);
  if (expectedNode === "sistema") {
    const systemNode = real(process.execPath);
    ok(!inside(systemNode, real(ROOT)) && !inside(systemNode, ROOT), `this check runs on the system Node (${systemNode})`);
    ok(!!exe && !equal(exe, systemNode), `the running agent does not use the system Node on the PATH (${systemNode})`);
    ok(!text.includes(systemNode), `the terminal command does not use the system Node on the PATH (${command})`);
  }
}

const page = await fetchUrl(`${base}/`);
ok(page?.status === 200 && (await page.text()).includes('id="root"'), "serve a janela do gerenciador");
ok(/frame-ancestors 'none'/.test(page?.headers.get("content-security-policy") || ""), "a janela não pode ficar dentro de outro site");
ok((await fetchUrl(`${base}/manifest.webmanifest`))?.status === 200, "manifesto para instalar como app");

ok((await fetchUrl(`${base}/api/call/boot`, { method: "POST", headers: { "content-type": "application/json" }, body: "[]" }))?.status === 401, "API sem o código: recusada");
ok((await fetchUrl(`${base}/api/call/boot`, { method: "POST", headers: { ...auth, origin: "https://evil.example" }, body: "[]" }))?.status === 403, "API chamada por outro site: recusada");
ok((await statusWithHost(state.port, "evil.example")) === 421, "Host de fora (DNS rebinding): recusado");
const boot = await fetchUrl(`${base}/api/call/boot`, { method: "POST", headers: auth, body: "[]" });
const b = boot && (await boot.json());
ok(b?.ok && b.value.version === version && b.value.catalog.items.length > 50, "API com o código: responde (versão e catálogo)");

const entry = await fetchUrl(`${base}/api/entry`, { method: "POST", headers: auth, body: "{}" });
const { code } = (entry && (await entry.json())) || {};
const entered = await fetchUrl(`${base}/enter?c=${code}&to=%2F`);
ok(entered?.status === 302 && /HttpOnly; SameSite=Strict/.test(entered.headers.get("set-cookie") || ""), "código de entrada abre a sessão (cookie HttpOnly, SameSite=Strict)");
ok((await fetchUrl(`${base}/enter?c=${code}`))?.status === 403, "o código de entrada vale uma vez só");
const cookie = (entered?.headers.get("set-cookie") || "").split(";")[0];
ok(!cookie.includes(state.token), "o cookie da janela não é o código secreto");
// The cookie only works for whoever says it comes from the window itself (Origin of this address): the browser sends this on its own, Node's fetch does not.
const fromWindow = { "content-type": "application/json", cookie, origin: base };
ok((await fetchUrl(`${base}/api/call/install`, { method: "POST", headers: { "content-type": "application/json", cookie }, body: JSON.stringify([["context7"]]) }))?.status === 401, "o cookie repetido sem Origin (fora da janela): recusado");
const cookieOnly = await fetchUrl(`${base}/api/call/install`, { method: "POST", headers: fromWindow, body: JSON.stringify([["context7"]]) });
ok(cookieOnly?.status === 403, "só com o cookie, instalar vira pedido para confirmar na janela (nada roda)");
ok((await fetchUrl(`${base}/api/entry`, { method: "POST", headers: fromWindow, body: "{}" }))?.status === 403, "o cookie não abre janela nova");

const ips = Object.values(networkInterfaces()).flat().filter((i) => i && i.family === "IPv4" && !i.internal).map((i) => i.address);
for (const ip of ips.slice(0, 3)) ok(!(await fetchUrl(`http://${ip}:${state.port}/health`)), `não responde pela rede (${ip})`);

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
