#!/usr/bin/env node
// Site maintenance mode. With "enabled": true in data/maintenance.json and MANUTENCAO=1 in the environment, replaces
// the pages of the exported site (apps/web/out) with a maintenance notice in Portuguese and English. The legal pages
// (terms, privacy, transparency, security, in both languages) stay live, and so do the redirect pages of the old
// addresses, which carry no content. What the manager and the installers read stays the same: app.json,
// catalog.json, courses.json, install.sh and install.ps1 (and their old names); robots.txt and
// .well-known/security.txt stay too. sitemap.xml keeps only the pages that stay live, and the navigation data
// (*.txt) of the replaced pages is deleted, so their real content does not leak.
// The build step of "Publish site" sets MANUTENCAO=1; "Validate", the tests of "Release" and a local build do not.
// To publish in maintenance from your computer: MANUTENCAO=1 npm run build && npm run publish-site.
// With "previewHash" (the SHA-256 of a preview key, 64 hex) the pages are not replaced: each one gets a gate that sends
// visitors to /maintenance.html and shows the real page only to a browser that opened the site once with
// ?preview=<key> (docs/specs/site/maintenance-mode.md R14 to R19). The key itself is never in the repository.
import { existsSync, readFileSync, readdirSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const DEFAULT_TEXT = "O site volta em breve.";
const DEFAULT_TEXT_EN = "The site will be back soon.";
const DEFAULT_BRAND = "Specialist Agent";
// Route groups of apps/web whose pages stay live in maintenance: the legal pages and the redirects of old addresses.
const LIVE_GROUPS = ["(legal-pt)", "(legal-en)", "(redirects)"];

/** A preview hash: the SHA-256 of the preview key, 64 lowercase hex (R14). Anything else is not a hash. */
export const isPreviewHash = (h) => typeof h === "string" && h.length === 64 && [...h].every((c) => "0123456789abcdef".includes(c));

/** The notice page's address in gate mode (R15). */
export const NOTICE_FILE = "maintenance.html";

/**
 * The gate put right after <head> of every page that would be replaced (R15 to R17). The page itself stays whole and
 * indexable: no noindex, no redirect, and without JavaScript (search engines that do not run it) it shows as it is.
 * With JavaScript, the notice (/maintenance.html) covers the page in a full-window frame, unless ?preview=<key> matches:
 * the browser hashes the key and, on a match, remembers the hash in localStorage and leaves the page uncovered;
 * ?preview=off forgets it. The page is hidden only while the key is being checked, so it never flashes. The parameter
 * leaves the address bar before anything else, so the key is not kept in the history entry.
 */
export function gateSnippet(hash) {
  if (!isPreviewHash(hash)) throw new Error("gateSnippet: the hash must be 64 lowercase hex");
  const js =
    `(function(){var H="${hash}",K="sa-preview";function show(){var s=document.getElementById("sa-gate");if(s)s.remove()}` +
    `function lock(){var d=document.documentElement,f=document.createElement("iframe");f.src="/${NOTICE_FILE}";f.title="Em manutenção · Under maintenance";` +
    `f.setAttribute("style","position:fixed;inset:0;width:100%;height:100%;border:0;margin:0;z-index:2147483647;visibility:visible;background:#f3f3f0");` +
    `d.appendChild(f);d.style.overflow="hidden";show()}` +
    `try{var u=new URL(location.href),k=u.searchParams.get("preview");` +
    `if(k!==null){u.searchParams.delete("preview");history.replaceState(history.state,"",u.pathname+u.search+u.hash);` +
    `if(k==="off"){localStorage.removeItem(K);lock();return}` +
    `crypto.subtle.digest("SHA-256",new TextEncoder().encode(k)).then(function(b){var h=Array.prototype.map.call(new Uint8Array(b),function(x){return(x<16?"0":"")+x.toString(16)}).join("");` +
    `if(h===H){localStorage.setItem(K,H);show()}else{localStorage.removeItem(K);lock()}},lock);return}` +
    `if(localStorage.getItem(K)===H)show();else lock()}catch(e){lock()}})();`
  return `<style id="sa-gate">html{visibility:hidden}</style><script>${js}</script>`;
}
/** Puts the gate right after the opening <head> tag; a page without one gets it at the very start. */
export function withGate(html, hash) {
  const snippet = gateSnippet(hash);
  const m = /<head(\s[^>]*)?>/i.exec(html);
  return m ? html.slice(0, m.index + m[0].length) + snippet + html.slice(m.index + m[0].length) : snippet + html;
}

/** The mode acts only when enabled is the boolean true and the publish step asked for it (MANUTENCAO=1). */
export const shouldApply = (config, env) => config?.enabled === true && env?.MANUTENCAO === "1";

const escapeText = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

/** The notice page: Portuguese first, then English (lang="en"), like the 404. Brand and e-mail come from data/config.json. */
export function noticePage({ text: ptText, textEn: enText, brand: brandName, email } = {}) {
  const brand = escapeText(brandName || DEFAULT_BRAND);
  const text = escapeText(ptText || DEFAULT_TEXT);
  const textEn = escapeText(enText || DEFAULT_TEXT_EN);
  const mail = email ? escapeText(email) : "";
  const contact = mail
    ? `\n  <p class="contato">Fale com a gente pelo <a href="mailto:${mail}">${mail}</a><span class="en" lang="en">Talk to us at <a href="mailto:${mail}">${mail}</a></span></p>`
    : "";
  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Em manutenção · Under maintenance · ${brand}</title>
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<style>
:root{--bg:#f3f3f0;--card:#fdfdfb;--ink:#17191c;--ink2:#5b6169;--line:#dcddd6;--acc:#b05a22;--link:#8f4719;--tag-bg:#f4e4d7;--tag-ink:#8f4719;--shadow:0 1px 2px rgba(23,25,28,.06),0 6px 18px rgba(23,25,28,.06);color-scheme:light}
@media (prefers-color-scheme:dark){:root{--bg:#121417;--card:#191c20;--ink:#e8eaed;--ink2:#9aa1a9;--line:#2a2f35;--acc:#e8894a;--link:#f2a372;--tag-bg:#3b2616;--tag-ink:#f2a372;--shadow:0 1px 2px rgba(0,0,0,.4),0 6px 18px rgba(0,0,0,.3);color-scheme:dark}}
*{box-sizing:border-box}
html,body{min-height:100%}
body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px 16px;background:var(--bg);color:var(--ink);font:16px/1.55 system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;-webkit-font-smoothing:antialiased}
main{width:100%;max-width:460px;background:var(--card);border:1px solid var(--line);border-radius:16px;padding:36px 28px 30px;text-align:center;box-shadow:var(--shadow)}
.marca{display:inline-flex;align-items:center;gap:10px;font-weight:800;font-size:20px;letter-spacing:-.01em;color:var(--ink)}
.marca svg{width:36px;height:36px;flex:none}
.tag{display:table;margin:22px auto 0;font:600 11.5px/1 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;letter-spacing:.1em;text-transform:uppercase;color:var(--tag-ink);background:var(--tag-bg);border-radius:999px;padding:7px 11px}
h1{margin:14px 0 8px;font-size:24px;line-height:1.25;letter-spacing:-.015em;text-wrap:balance}
h1 .en{display:block;margin-top:6px;font-size:17px;font-weight:600;color:var(--ink2)}
p{margin:0;color:var(--ink2)}
p+p{margin-top:8px}
.contato{margin-top:20px;padding-top:16px;border-top:1px solid var(--line);font-size:14px;color:var(--ink2)}
.contato .en{display:block;margin-top:4px}
a{color:var(--link);font-weight:600;text-underline-offset:2px}
a:focus-visible{outline:2px solid var(--acc);outline-offset:2px;border-radius:3px}
</style>
</head>
<body>
<main>
  <span class="marca"><svg viewBox="5 10.9 54 54" aria-hidden="true"><polygon points="32,13 54,25.7 32,38.4 10,25.7" fill="#FFB25E" stroke="#FFB25E" stroke-width="2.4" stroke-linejoin="round"/><polygon points="10,25.7 32,38.4 32,62.8 10,50.1" fill="#F07B1F" stroke="#F07B1F" stroke-width="2.4" stroke-linejoin="round"/><polygon points="32,38.4 54,25.7 54,50.1 32,62.8" fill="#C7570F" stroke="#C7570F" stroke-width="2.4" stroke-linejoin="round"/><polygon points="10,31.9 32,44.6 32,48.8 10,36.1" fill="#FFF4E8"/><polygon points="32,44.6 54,31.9 54,36.1 32,48.8" fill="#F1D4BB"/><polygon points="10,39.3 32,52 32,56.2 10,43.5" fill="#FFF4E8"/><polygon points="32,52 54,39.3 54,43.5 32,56.2" fill="#F1D4BB"/></svg><span>${brand}</span></span>
  <span class="tag">Em manutenção · <span lang="en">Under maintenance</span></span>
  <h1>Estamos preparando uma versão nova <span class="en" lang="en">We are preparing a new version</span></h1>
  <p>${text}</p>
  <p lang="en">${textEn}</p>${contact}
</main>
</body>
</html>
`;
}

/**
 * The pages that stay live: the route of each page.tsx in the live groups of apps/web, as a path without the leading
 * slash ("terms", "pt/terms", and the old addresses that redirect, like "termos").
 */
export function livePages(appDir) {
  const pages = [];
  const walk = (folder, route) => {
    for (const name of readdirSync(folder)) {
      if (!statSync(join(folder, name)).isDirectory()) continue;
      const path = route ? `${route}/${name}` : name;
      if (existsSync(join(folder, name, "page.tsx"))) pages.push(path);
      walk(join(folder, name), path);
    }
  };
  for (const group of LIVE_GROUPS) if (existsSync(join(appDir, group))) walk(join(appDir, group), "");
  return pages;
}

/** Keeps in the sitemap only the <url> entries of the pages that stay live; the others now answer with the noindex notice. */
export function filterSitemap(xml, keep) {
  return xml.replace(/[ \t]*<url>[\s\S]*?<\/url>\r?\n?/g, (entry) => {
    const loc = /<loc>([^<]*)<\/loc>/.exec(entry)?.[1] || "";
    let path = "";
    try {
      path = new URL(loc).pathname.replace(/^\/+|\/+$/g, "");
    } catch {
      return "";
    }
    return keep.has(path) ? entry : "";
  });
}

const isNavigationData = (name) => name.startsWith("__next.");

/**
 * Applies the mode to an exported site: every .html outside the kept pages becomes the notice (404.html included),
 * the navigation data (*.txt) of those pages is deleted and sitemap.xml keeps only the kept pages. Other files
 * (robots.txt, .well-known/security.txt, the JSON and the installers) do not change.
 */
export function applyMaintenance(site, page, keepPages = [], previewHash = null) {
  const gate = isPreviewHash(previewHash);
  const keep = new Set(keepPages);
  let replaced = 0;
  let removed = 0;
  // route: the path of the folder inside the site, without slashes at the ends ("" at the top, "pt" in out/pt).
  const walk = (folder, route, insideNavigation) => {
    // Dirents, not statSync: no check-then-use race between the stat and the read or write (CodeQL js/file-system-race).
    const entries = readdirSync(folder, { withFileTypes: true });
    const names = entries.map((entry) => entry.name);
    for (const entry of entries) {
      const name = entry.name;
      const filePath = join(folder, name);
      const path = route ? `${route}/${name}` : name;
      if (keep.has(path)) continue; // the folder of a kept page (terms/index.html and its navigation data)
      if (entry.isDirectory()) {
        if (!route && name === "_next") continue; // scripts and styles, still used by the kept pages
        walk(filePath, path, insideNavigation || isNavigationData(name));
        continue;
      }
      if (name.endsWith(".html")) {
        if (keep.has(path.slice(0, -5))) continue;
        // Gate mode (R15): the real page stays, behind the gate; otherwise the notice replaces it.
        writeFileSync(filePath, gate ? withGate(readFileSync(filePath, "utf8"), previewHash) : page);
        replaced++;
      } else if (name.endsWith(".txt") && !gate) {
        const base = name.slice(0, -4);
        const pageData = names.includes(base + ".html") && !keep.has(path.slice(0, -4));
        if (insideNavigation || isNavigationData(name) || pageData) {
          unlinkSync(filePath);
          removed++;
        }
      }
    }
  };
  walk(site, "", false);
  if (gate) writeFileSync(join(site, NOTICE_FILE), page);
  const sitemap = join(site, "sitemap.xml");
  // Gate mode keeps every page in the sitemap: the pages are whole and stay indexed (R18).
  if (!gate) {
    // One read, then the write; a missing sitemap is skipped (no exists-then-read race).
    let xml = null;
    try {
      xml = readFileSync(sitemap, "utf8");
    } catch {
      xml = null;
    }
    if (xml !== null) writeFileSync(sitemap, filterSitemap(xml, keep));
  }
  return { replaced, removed };
}

const readJson = (file) => {
  try {
    return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
  } catch {
    return {};
  }
};

/** Runs the mode on a repository folder; returns the exit code. */
export function run({ root = ROOT, env = process.env, log = console.log, warn = console.error } = {}) {
  // Read once, with no check before it: a missing file means maintenance off.
  let config = {};
  try {
    config = JSON.parse(readFileSync(join(root, "data", "maintenance.json"), "utf8"));
  } catch (e) {
    if (e.code !== "ENOENT") throw e;
  }
  if ("enabled" in config && typeof config.enabled !== "boolean") warn(`data/maintenance.json: "enabled" must be true or false, got ${JSON.stringify(config.enabled)}; maintenance stays off.`);
  if (!shouldApply(config, env)) return 0;
  const site = join(root, "apps", "web", "out");
  if (!existsSync(site)) {
    warn("apps/web/out is missing. Run the build first.");
    return 1;
  }
  // A config read failure must not break the build: the notice goes out with the default brand and no contact line.
  const siteConfig = readJson(join(root, "data", "config.json"));
  const page = noticePage({ text: config.text, textEn: config.textEn, brand: siteConfig.brand?.name, email: siteConfig.owner?.email });
  const kept = livePages(join(root, "apps", "web", "src", "app"));
  if (config.previewHash !== undefined && !isPreviewHash(config.previewHash)) warn(`data/maintenance.json: "previewHash" must be 64 lowercase hex; the pages are replaced by the notice, with no preview.`);
  const gate = isPreviewHash(config.previewHash);
  const { replaced, removed } = applyMaintenance(site, page, kept, gate ? config.previewHash : null);
  if (gate) log(`Maintenance mode with preview: ${replaced} pages behind the gate, notice at /${NOTICE_FILE}; live: ${kept.join(", ") || "none"}.`);
  else log(`Maintenance mode: ${replaced} pages replaced by the notice, ${removed} navigation files removed; live: ${kept.join(", ") || "none"}.`);
  return 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) process.exit(run());
