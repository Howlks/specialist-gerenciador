#!/usr/bin/env node
// After next build: checks what GitHub Pages needs and also leaves each page at <rota>/index.html.
// Next writes the navigation data for /packs into a folder out/packs/; if the server treats /packs as
// that folder, it finds the index.html in it. /termos.html and /termos keep working.
import { copyFileSync, existsSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const OUT = fileURLToPath(new URL("../out", import.meta.url));

for (const name of readdirSync(OUT)) {
  if (!name.endsWith(".html") || name === "index.html") continue;
  const folder = join(OUT, name.slice(0, -5));
  if (existsSync(folder) && statSync(folder).isDirectory() && !existsSync(join(folder, "index.html"))) copyFileSync(join(OUT, name), join(folder, "index.html"));
}

// Per-segment navigation data: the export writes out/explorar/__next.<grupo>/explorar/__PAGE__.txt, but the browser
// requests out/explorar/__next.<grupo>.explorar.__PAGE__.txt (with dots). Without the copy, each top link gave a 404 in the console.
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

const missing = [".nojekyll", "index.html", "404.html", "catalog.json", "app.json", "cursos.json", "termos.html", "terms.html", ".well-known/security.txt", "robots.txt"].filter((f) => !existsSync(join(OUT, f)));
if (missing.length) {
  console.error("Export incompleto, faltam: " + missing.join(", "));
  process.exit(1);
}
console.log("Site estático pronto em apps/web/out" + (existsSync(join(OUT, "CNAME")) ? " (com CNAME)." : "."));
