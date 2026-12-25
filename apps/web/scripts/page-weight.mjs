#!/usr/bin/env node
// The JavaScript and the CSS each type of page of the export loads, in gzip, with a budget for each (site/site-speed.md
// R6, R7). `node apps/web/scripts/page-weight.mjs` after a build prints the table; export-weight.test.ts checks it in `npm test`.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { gzipSync } from "node:zlib";

const KB = 1024;
/**
 * One page of each type: what it may load, in KB (1024 bytes) of gzip. `js` leaves out the catalog, which grows with every
 * item; `catalog` says the type needs it. `items/*` is the first page of the folder, so no budget depends on one item.
 */
export const BUDGET = {
  index: { js: 325, css: 32, catalog: true },
  explore: { js: 318, css: 30, catalog: true },
  "items/*": { js: 312, css: 30, catalog: true },
  packs: { js: 332, css: 30, catalog: true },
  "packs/*": { js: 332, css: 30, catalog: true },
  setup: { js: 317, css: 30, catalog: true },
  account: { js: 315, css: 31, catalog: true },
  creators: { js: 317, css: 30, catalog: true },
  "creators/*": { js: 313, css: 30, catalog: true },
  "how-it-works": { js: 312, css: 32, catalog: true },
  help: { js: 311, css: 30, catalog: true },
  privacy: { js: 148, css: 24 },
  "security/*": { js: 148, css: 24 },
  404: { js: 145, css: 5 },
};
/** The catalog that goes with the JavaScript: bytes of gzip for each item and pack, so a new item never breaks the budget. */
export const CATALOG_BYTES_PER_ENTRY = 750;

/** The HTML of a page; of `folder/*`, the first page of the folder. */
function htmlOf(out, page) {
  const name = page.endsWith("/*") ? join(page.slice(0, -2), readdirSync(join(out, page.slice(0, -2))).filter((f) => f.endsWith(".html")).sort()[0]) : page + ".html";
  return readFileSync(join(out, name), "utf8");
}

/** The files the HTML asks for, without the ones only old browsers load (`noModule`). */
function filesOf(html) {
  const js = [...html.matchAll(/<script\b[^>]*\bsrc="(\/_next\/[^"]+\.js)"[^>]*>/g)].filter((m) => !/\bnomodule\b/i.test(m[0])).map((m) => m[1]);
  const css = [...html.matchAll(/<link\b[^>]*>/g)].filter((m) => /\brel="stylesheet"/.test(m[0])).map((m) => m[0].match(/\bhref="([^"]+\.css)"/)?.[1]).filter(Boolean);
  return { js: [...new Set(js)], css: [...new Set(css)] };
}

/** `{ js, css, catalog }` in bytes of gzip; `catalog` is the chunk with the catalog data, 0 on a page without it. */
export function pageWeight(out, page) {
  const { js, css } = filesOf(htmlOf(out, page));
  const read = (f) => readFileSync(join(out, f));
  const size = (list) => list.reduce((n, f) => n + gzipSync(read(f)).length, 0);
  const data = js.filter((f) => read(f).includes('"starThreshold":'));
  return { js: size(js.filter((f) => !data.includes(f))), css: size(css), catalog: size(data) };
}

/** What is over the budget, one line each, in words that say what to do; empty when all fits. */
export function overBudget(out, entries) {
  return Object.entries(BUDGET).flatMap(([page, max]) => {
    const now = pageWeight(out, page);
    const lines = ["js", "css"].filter((k) => now[k] > max[k] * KB).map((k) => `${page}: ${(now[k] / KB).toFixed(1)} KB of ${k}, over the ${max[k]} KB budget`);
    if (!max.catalog && now.catalog) lines.push(`${page}: loads the catalog, and this type of page does not need it`);
    if (now.catalog > entries * CATALOG_BYTES_PER_ENTRY) lines.push(`${page}: ${Math.round(now.catalog / entries)} bytes of catalog per item and pack, over ${CATALOG_BYTES_PER_ENTRY}`);
    return lines;
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const out = fileURLToPath(new URL("../out", import.meta.url));
  if (!existsSync(out)) throw new Error("Run npm run build first: there is no apps/web/out.");
  const kb = (n) => (n / KB).toFixed(1).padStart(7);
  for (const [page, max] of Object.entries(BUDGET)) {
    const w = pageWeight(out, page);
    console.log(`${page.padEnd(24)} js ${kb(w.js)} of ${max.js}  css ${kb(w.css)} of ${max.css}  catalog ${kb(w.catalog)}`);
  }
}
