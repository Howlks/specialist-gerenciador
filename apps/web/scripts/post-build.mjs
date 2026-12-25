#!/usr/bin/env node
// After next build: checks what GitHub Pages needs and also leaves each page at <rota>/index.html.
// Next writes the navigation data for /packs into a folder out/packs/; if the server treats /packs as
// that folder, it finds the index.html in it. /terms.html and /terms keep working, and so do /pt/terms.html and /pt/terms.
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { copyName, WIDTHS } from "./cover-sizes.mjs";
import { creatorPagesOf } from "./creator-pages.mjs";
import { feedHashProblem } from "./feed-hash.mjs";

const OUT = fileURLToPath(new URL("../out", import.meta.url));

// One page per catalog item (site/item-page.md R1), its report in each language (site/security-and-seals.md R20) and one
// per official pack (site/pack-page.md R1): the folder copy below needs items/<id>/, security/<id>/, pt/security/<id>/ and
// packs/<id>/ to exist, and the Linux build does not always make them.
const CATALOG = JSON.parse(readFileSync(fileURLToPath(new URL("../../../catalog/catalog.json", import.meta.url)), "utf8"));
const itemReportPages = CATALOG.items.flatMap((m) => [`security/${m.id}`, `pt/security/${m.id}`]);
const packPages = CATALOG.packs.map((p) => `packs/${p.id}`);
// The newsletter list and one page per published issue (site/newsletter.md R1, R2): the same, and with no issue the
// list has no page under it to make its folder.
const NEWSLETTER = JSON.parse(readFileSync(fileURLToPath(new URL("../../../catalog/newsletter.json", import.meta.url)), "utf8"));
const newsletterPages = ["newsletter", ...NEWSLETTER.issues.map((issue) => `newsletter/${issue.week}`)];
// One page per creator of the catalog videos (site/creator-page.md R1): the names come from the export itself, and
// export.test.ts checks there is one for each creator.
const creatorPages = creatorPagesOf(OUT);
// The ecosystem report list and one page per published quarter (operations/ecosystem-report.md R7). With none published,
// the list goes out of the export in both languages, so both addresses answer 404: Next refuses a route with no page.
const ECOSYSTEM = JSON.parse(readFileSync(fileURLToPath(new URL("../../../data/ecosystem-reports.json", import.meta.url)), "utf8"));
const quarters = ECOSYSTEM.reports.filter((r) => r.published === true).map((r) => r.quarter);
const reportPages = quarters.length ? ["report", ...quarters.map((q) => `report/${q}`)] : [];
if (!quarters.length) for (const page of ["report", "pt/report"]) for (const end of ["", ".html", ".txt"]) rmSync(join(OUT, page + end), { recursive: true, force: true });
// Every page has its Portuguese twin under pt/ (site/language.md R17); the item reports already list theirs.
const sitePages = [...CATALOG.items.map((m) => `items/${m.id}`), ...packPages, ...newsletterPages, "creators", ...creatorPages, ...reportPages];
const foldered = [...itemReportPages, ...sitePages, ...sitePages.map((p) => `pt/${p}`)];
for (const page of foldered) if (existsSync(join(OUT, page + ".html"))) mkdirSync(join(OUT, page), { recursive: true });

const pageFolders = (d) => {
  for (const name of readdirSync(d)) {
    const path = join(d, name);
    if (statSync(path).isDirectory()) {
      if (name !== "_next" && !name.startsWith("__next.")) pageFolders(path);
      continue;
    }
    if (!name.endsWith(".html") || name === "index.html") continue;
    const folder = join(d, name.slice(0, -5));
    if (existsSync(folder) && statSync(folder).isDirectory() && !existsSync(join(folder, "index.html"))) copyFileSync(path, join(folder, "index.html"));
  }
};
pageFolders(OUT);

// Per-segment navigation data: the export writes out/explore/__next.<grupo>/explore/__PAGE__.txt, but the browser
// requests out/explore/__next.<grupo>.explore.__PAGE__.txt (with dots). Without the copy, each top link gave a 404 in the console.
const filesOf = (d) => readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? filesOf(join(d, n)).map((f) => [n, ...f]) : [[n]]));
const nextFolders = (d) => readdirSync(d).flatMap((n) => {
  const p = join(d, n);
  if (!statSync(p).isDirectory() || n === "_next") return [];
  return n.startsWith("__next.") ? [[d, n]] : nextFolders(p);
});
for (const [parent, name] of nextFolders(OUT)) {
  for (const parts of filesOf(join(parent, name))) {
    const plan = join(parent, [name, ...parts].join("."));
    if (!existsSync(plan)) copyFileSync(join(parent, name, ...parts), plan);
  }
}

// The small copies of each pack's cover (site/pack-cover.md R9).
const coverCopies = CATALOG.packs.flatMap((p) => (p.cover ? WIDTHS.map((w) => `cover-sizes/${copyName(p.cover.replace(/^\/covers\/|\.png$/g, ""), w)}`) : []));
const required = [...new Set(coverCopies), ".nojekyll", "index.html", "404.html", "catalog.json", "app.json", "courses.json", "community.json", "tips.json", "numbers.json", "feed.xml", "feed.json", "news.html", "newsletter.xml", "install.ps1", "install.sh", "badge/install.svg", "terms.html", "pt/terms.html", "packs.html", "packs/index.html", "pt.html", "pt/index.html", "pt/explore.html", "pt/packs.html", "pt/packs/index.html", "security/index.html", "pt/security/index.html", ".well-known/security.txt", "robots.txt", ...foldered.flatMap((p) => [p + ".html", p + "/index.html"])];
const missing = required.filter((f) => !existsSync(join(OUT, f)));
if (missing.length) {
  console.error("Export incompleto, faltam: " + missing.join(", "));
  process.exit(1);
}
// One share image per catalog item (site/share.md R6): a 1200 by 630 PNG at og/items/<id>.png.
const pngSize = (file) => {
  if (!existsSync(file)) return '';
  const png = readFileSync(file);
  return png.subarray(1, 4).toString() === 'PNG' ? png.readUInt32BE(16) + 'x' + png.readUInt32BE(20) : '';
};
// Plus one per page people pass on (R10, PAGE_IMAGES in src/lib/seo.ts).
const badImages = [...CATALOG.items.map((m) => `og/items/${m.id}.png`), ...["pack", "setup", "community", "profiles", "creators"].map((p) => `og/pages/${p}.png`)].filter((f) => pngSize(join(OUT, f)) !== '1200x630');
if (badImages.length) {
  console.error('Export com imagem de compartilhar faltando ou errada: ' + badImages.join(', '));
  process.exit(1);
}
// The skill .zip files and skills/index.json (site/install-with-ai.md R15) are not in the list above: the "Publish
// site" step writes them after this script, so skills/ is the one folder the export leaves to that step. A skills/
// already here (a build run again after the step) is allowed and checked: every .zip its index lists is there, with
// the size it says.
let skillIndex = null;
try {
  skillIndex = JSON.parse(readFileSync(join(OUT, "skills", "index.json"), "utf8"));
} catch (e) {
  if (e.code !== "ENOENT") skillIndex = { skills: null };
}
if (skillIndex) {
  const list = Array.isArray(skillIndex.skills) ? skillIndex.skills : null;
  const sizeOf = (f) => {
    try {
      return statSync(join(OUT, f)).size;
    } catch {
      return -1;
    }
  };
  const bad = list ? list.filter((s) => typeof s?.file !== "string" || !s.file.startsWith("skills/") || sizeOf(s.file) !== s.bytes).map((s) => String(s?.file)) : ["skills/index.json"];
  if (bad.length) {
    console.error("Export com .zip de skill faltando ou diferente do índice: " + bad.join(", "));
    process.exit(1);
  }
}
const feedProblem = feedHashProblem(OUT);
if (feedProblem) {
  console.error("Export com problema: " + feedProblem + ". Rode npm run data antes do build.");
  process.exit(1);
}
console.log("Site estático pronto em apps/web/out" + (existsSync(join(OUT, "CNAME")) ? " (com CNAME)." : "."));
